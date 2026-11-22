import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { publicExtractionJson } from "./public-extraction.server";
import { MODEL_ROUTING } from "./models";
const claude = vi.hoisted(() => vi.fn());
vi.mock("./claude.server", () => ({ claudeJson: claude }));
const schema = z.object({ elections: z.array(z.object({ year: z.number() })) });
const valid = { elections: [{ year: 2026 }] };
const run = (text = "Public SEC filing") =>
  publicExtractionJson(
    "extract public JSON",
    text,
    schema,
    {},
    "original-test",
    "deepseek-test",
    "deepseek-flash",
  );
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
describe("public-only extraction", () => {
  it("uses DeepSeek JSON and records the actual model", async () => {
    const f = vi
      .fn()
      .mockResolvedValue(
        Response.json({
          model: "deepseek-flash",
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(valid) } }],
        }),
      );
    vi.stubGlobal("fetch", f);
    expect(await run()).toEqual({ result: valid, model: "deepseek-flash" });
    const init = f.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "deepseek-flash",
      response_format: { type: "json_object" },
    });
    expect(claude).not.toHaveBeenCalled();
  });
  for (const content of ["not JSON", '{"elections":[{"year":"invented"}]}'])
    it("falls back on malformed extraction", async () => {
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(
            Response.json({
              model: "deepseek-flash",
              choices: [{ finish_reason: "stop", message: { content } }],
            }),
          ),
      );
      claude.mockResolvedValue({ result: valid, model: "claude-haiku-5-5" });
      expect((await run()).model).toBe("claude-haiku-5-5");
      expect(claude.mock.calls[0]?.[4]).toBe("claude-haiku-5-5");
    });
  it("skips DeepSeek before sending an over-budget filing", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    claude.mockResolvedValue({ result: valid, model: "claude-haiku-5-5" });
    expect((await run("x".repeat(MODEL_ROUTING.deepseekMaxInputBytes + 1))).model).toBe(
      "claude-haiku-5-5",
    );
    expect(f).not.toHaveBeenCalled();
  });
  it("falls back when the public provider fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unavailable", { status: 429 })));
    claude.mockResolvedValue({ result: valid, model: "claude-haiku-5-5" });
    expect((await run()).model).toBe("claude-haiku-5-5");
  });
});
