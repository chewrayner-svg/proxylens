import { afterEach, describe, it, expect, vi } from "vitest";
import { claudeJson } from "./claude.server";
import { MODELS } from "./models";
afterEach(() => vi.unstubAllGlobals());
function response(stop = "end_turn") {
  const frames = [
    { type: "message_start", message: { model: "claude-haiku-5-5" } },
    { type: "ping" },
    { type: "content_block_delta", delta: { type: "thinking_delta", thinking: "" } },
    { type: "content_block_delta", delta: { type: "text_delta", text: '{"ok":true}' } },
    { type: "message_delta", delta: { stop_reason: stop } },
    { type: "message_stop" },
  ];
  const bytes = new TextEncoder().encode(
    frames.map((e) => "data: " + JSON.stringify(e) + "\n\n").join(""),
  );
  let i = 0;
  return new Response(
    new ReadableStream({
      pull(c) {
        if (i >= bytes.length) c.close();
        else {
          c.enqueue(bytes.slice(i, i + 7));
          i += 7;
        }
      },
    }),
  );
}
describe("Haiku protocol", () => {
  it("uses Haiku high effort schema streaming and no fallbacks", async () => {
    const fetcher = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetcher);
    const r = await claudeJson("policy", "document", {}, "test-key", MODELS.proxy);
    expect(r).toEqual({ result: { ok: true }, model: "claude-haiku-5-5" });
    const request = fetcher.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(request.body));
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.output_config.effort).toBe("high");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.stream).toBe(true);
    expect(body).not.toHaveProperty("fallbacks");
    expect(request.headers).not.toHaveProperty("anthropic-beta");
  });
  it("ends refusals without replay", async () => {
    const fetcher = vi.fn().mockResolvedValue(response("refusal"));
    vi.stubGlobal("fetch", fetcher);
    await expect(claudeJson("p", "d", {}, "test-key", MODELS.proxy)).rejects.toThrow("declined");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects max_tokens", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("max_tokens")));
    await expect(claudeJson("p", "d", {}, "test-key", MODELS.proxy)).rejects.toThrow("max_tokens");
  });
});
