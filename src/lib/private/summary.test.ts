import { afterEach, describe, it, expect, vi } from "vitest";
import { publicSummary } from "./summary.server";
import type { CHData } from "./companies-house.server";
const claude = vi.hoisted(() => vi.fn());
vi.mock("../engine/claude.server", () => ({ claudeJson: claude }));
const data: CHData = {
  profile: {
    company_name: "Public Test",
    company_number: "12345678",
    company_status: "active",
    date_of_creation: "2000-01-01",
  },
  officers: [],
  pscs: [],
  filings: [],
  charges: [],
  appointments: [],
  limitations: [],
};
const result = {
  summary: "This is a public register summary based on supplied data.",
  questions: [
    "Who controls votes?",
    "Who approves conflicts?",
    "How often does the board meet?",
    "What information is shared?",
    "What happens when a founder leaves?",
  ],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
describe("public-only summary routing", () => {
  it("uses deepseek-flash with JSON output for public register data", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json({
          model: "deepseek-flash",
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }],
        }),
      );
    vi.stubGlobal("fetch", fetcher);
    expect((await publicSummary(data, [], "test-deepseek", "test-claude")).model).toBe(
      "deepseek-flash",
    );
    const request = fetcher.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(request.body));
    expect(body.model).toBe("deepseek-flash");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(claude).not.toHaveBeenCalled();
  });
  it("falls back to Haiku on invalid DeepSeek JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({
            choices: [{ finish_reason: "stop", message: { content: '{"invented":true}' } }],
          }),
        ),
    );
    claude.mockResolvedValue({ result, model: "claude-haiku-5-5" });
    expect((await publicSummary(data, [], "test-deepseek", "test-claude")).model).toBe(
      "claude-haiku-5-5",
    );
    expect(claude.mock.calls[0]?.[4]).toBe("claude-haiku-5-5");
  });
  it("falls back once when DeepSeek fails", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("Service unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    claude.mockResolvedValue({ result, model: "claude-haiku-5-5" });
    await publicSummary(data, [], "test-deepseek", "test-claude");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(claude).toHaveBeenCalledTimes(1);
  });
});
