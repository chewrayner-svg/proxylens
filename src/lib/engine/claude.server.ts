import { MODELS, MODEL_ROUTING } from "./models";
export class ClaudeHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function claudeJson(
  system: string,
  user: string,
  schema: unknown,
  key: string,
  model: string,
  onProgress?: (message: string) => Promise<void>,
) {
  const request = async (fallback: boolean) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
        ...(fallback ? { "anthropic-beta": MODEL_ROUTING.opusFallbackBeta } : {}),
      },
      body: JSON.stringify({
        model,
        max_tokens: 64000,
        stream: true,
        system,
        output_config: { effort: MODELS.claudeEffort, format: { type: "json_schema", schema } },
        messages: [{ role: "user", content: user }],
        ...(fallback ? { fallbacks: "default" } : {}),
      }),
    });
  const useFallback = model === MODELS.proxy || model === MODELS.confidentialDocument;
  let response = await request(useFallback);
  if (useFallback && response.status === 400) {
    const body = await response.clone().text();
    if (/fallback/i.test(body)) response = await request(false);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new ClaudeHttpError(
      response.status,
      `Anthropic (${response.status}): ${body?.error?.message ?? "Unable to analyse this document."}`,
    );
  }
  if (!response.body) throw new Error("Anthropic returned an empty response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "",
    text = "",
    stop = "",
    actualModel = model,
    lastReport = 0,
    completed = false;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    buffer = buffer.replace(/\r\n/g, "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = frame
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("\n");
      if (data) {
        const event = JSON.parse(data);
        if (event.type === "message_start" && event.message?.model)
          actualModel = event.message.model;
        if (event.type === "content_block_delta" && event.delta?.type === "text_delta") {
          text += event.delta.text;
          if (onProgress && text.length - lastReport >= 2000) {
            lastReport = text.length;
            await onProgress(
              `Writing assessment (${Math.floor(text.length / 1000)}k characters)...`,
            );
          }
        }
        if (event.type === "message_delta" && event.delta?.stop_reason)
          stop = event.delta.stop_reason;
        if (event.type === "error") {
          const status =
            event.error?.type === "rate_limit_error"
              ? 429
              : event.error?.type === "overloaded_error"
                ? 529
              : event.error?.type === "authentication_error"
                ? 401
                : event.error?.type === "permission_error"
                  ? 403
                  : 500;
          throw new ClaudeHttpError(
            status,
            `Anthropic: ${event.error?.message ?? "Analysis stream failed."}`,
          );
        }
        if (event.type === "message_stop") completed = true;
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
  if (stop === "refusal") throw new Error("Claude declined to analyse this document.");
  if (stop === "max_tokens") throw new Error("The analysis was cut off (max_tokens).");
  if (!completed)
    throw new Error("The analysis stream ended before completion. Please start a fresh request.");
  return { result: JSON.parse(text), model: actualModel };
}

// Auth, rate-limit and overload failures (including Anthropic's 529 overloaded) permit one Haiku retry.
export const FALLBACK_STATUSES = [401, 403, 429, 503, 529];
// Confidential text has no DeepSeek path. Only auth/quota errors permit a Haiku retry using the same second key.
export async function highIntelligenceJson(
  system: string,
  user: string,
  schema: unknown,
  _unusedLegacyKey: string,
  secondKey: string,
  model: string,
  onProgress?: (message: string) => Promise<void>,
) {
  if (!secondKey) throw new Error("The second Anthropic key is not configured.");
  try {
    return await claudeJson(system, user, schema, secondKey, model, onProgress);
  } catch (error) {
    if (!(error instanceof ClaudeHttpError) || !FALLBACK_STATUSES.includes(error.status)) throw error;
    await onProgress?.(
      "Primary Claude model is rate-limited or overloaded; continuing with Claude Haiku on the same key…",
    );
    return claudeJson(system, user, schema, secondKey, MODELS.highFallback, onProgress);
  }
}
