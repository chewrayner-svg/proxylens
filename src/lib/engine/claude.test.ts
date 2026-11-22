import { afterEach, describe, it, expect, vi } from "vitest";
import { claudeJson, highIntelligenceJson } from "./claude.server";
import { MODELS } from "./models";
afterEach(() => vi.unstubAllGlobals());
function response(stop = "end_turn", model = "claude-haiku-5-5") {
  const frames = [
    { type: "message_start", message: { model } },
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
    const r = await claudeJson("policy", "document", {}, "test-key", MODELS.highFallback);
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
    await expect(claudeJson("p", "d", {}, "test-key", MODELS.highFallback)).rejects.toThrow(
      "declined",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects max_tokens", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("max_tokens")));
    await expect(claudeJson("p", "d", {}, "test-key", MODELS.highFallback)).rejects.toThrow(
      "max_tokens",
    );
  });
});

describe("Opus second-key routing", () => {
  it("routes both high-intelligence tasks to Opus and retains its actual model", async () => {
    expect(MODELS.proxy).toBe("claude-opus-5-5");
    expect(MODELS.confidentialDocument).toBe("claude-opus-5-5");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response("end_turn", "claude-opus-5-5")));
    expect(
      (await highIntelligenceJson("p", "d", {}, "original-test", "second-test", MODELS.proxy))
        .model,
    ).toBe("claude-opus-5-5");
  });
  it("does not fallback on Opus max_tokens", async () => {
    const f = vi.fn().mockResolvedValue(response("max_tokens"));
    vi.stubGlobal("fetch", f);
    await expect(
      highIntelligenceJson("p", "d", {}, "original-test", "second-test", MODELS.proxy),
    ).rejects.toThrow("max_tokens");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("falls back on an in-stream rate-limit error", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          'data: {"type":"error","error":{"type":"rate_limit_error","message":"rate limited"}}\n\n',
        ),
      )
      .mockResolvedValueOnce(response());
    vi.stubGlobal("fetch", f);
    expect(
      (await highIntelligenceJson("p", "d", {}, "original-test", "second-test", MODELS.proxy))
        .model,
    ).toBe("claude-haiku-5-5");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("uses Opus high effort streaming JSON schema with refusal fallback", async () => {
    const fetcher = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetcher);
    await highIntelligenceJson("p", "d", {}, "original-test", "second-test", "claude-opus-5-5");
    const request = fetcher.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(request.body));
    expect(request.headers).toMatchObject({
      "x-api-key": "second-test",
      "anthropic-beta": "server-side-fallback-2026-07-01",
    });
    expect(body).toMatchObject({
      model: "claude-opus-5-5",
      stream: true,
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema" } },
    });
  });
  it("retries unsupported fallback once without header or body field", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: { message: "unsupported fallback" } }, { status: 400 }),
      )
      .mockResolvedValueOnce(response());
    vi.stubGlobal("fetch", fetcher);
    await highIntelligenceJson("p", "d", {}, "original-test", "second-test", "claude-opus-5-5");
    expect(fetcher).toHaveBeenCalledTimes(2);
    const request = fetcher.mock.calls[1]?.[1] as RequestInit;
    expect(request.headers).not.toHaveProperty("anthropic-beta");
    expect(JSON.parse(String(request.body))).not.toHaveProperty("fallbacks");
  });
  for (const status of [401, 403, 429])
    it(`falls back to original-key Haiku on ${status}`, async () => {
      const fetcher = vi
        .fn()
        .mockResolvedValueOnce(Response.json({ error: { message: "unavailable" } }, { status }))
        .mockResolvedValueOnce(response());
      vi.stubGlobal("fetch", fetcher);
      const result = await highIntelligenceJson(
        "p",
        "d",
        {},
        "original-test",
        "second-test",
        "claude-opus-5-5",
      );
      const request = fetcher.mock.calls[1]?.[1] as RequestInit;
      expect(request.headers).toMatchObject({ "x-api-key": "original-test" });
      expect(JSON.parse(String(request.body)).model).toBe("claude-haiku-5-5");
      expect(result.model).toBe("claude-haiku-5-5");
    });
  it("does not replay refusal or unrelated server failure", async () => {
    const fetcher = vi.fn().mockResolvedValue(response("refusal"));
    vi.stubGlobal("fetch", fetcher);
    await expect(
      highIntelligenceJson("p", "d", {}, "original-test", "second-test", "claude-opus-5-5"),
    ).rejects.toThrow("declined");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
