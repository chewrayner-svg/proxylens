import { z } from "zod";
import { claudeJson } from "./claude.server";
import { MODELS, MODEL_ROUTING } from "./models";
const completionSchema = z.object({
  model: z.string(),
  choices: z
    .array(
      z.object({
        finish_reason: z.literal("stop"),
        message: z.object({ content: z.string() }),
      }),
    )
    .min(1),
});
// Callers pass SEC public filings only. Never import this helper into document analysis.
export async function publicExtractionJson<T>(
  system: string,
  publicText: string,
  schema: z.ZodType<T>,
  jsonSchema: unknown,
  originalKey: string,
  deepseekKey: string | undefined,
  model: string,
  onProgress?: (message: string) => Promise<void>,
) {
  if (
    deepseekKey &&
    new TextEncoder().encode(system + publicText + JSON.stringify(jsonSchema)).length <=
      MODEL_ROUTING.deepseekMaxInputBytes
  ) {
    try {
      await onProgress?.("Extracting public filing data with DeepSeek…");
      const response = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${deepseekKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          max_tokens: MODEL_ROUTING.deepseekMaxOutputTokens,
          response_format: { type: "json_object" },
          thinking: { type: "disabled" },
          messages: [
            {
              role: "system",
              content: system + "\nReturn JSON matching this schema: " + JSON.stringify(jsonSchema),
            },
            { role: "user", content: publicText },
          ],
        }),
      });
      if (!response.ok) throw new Error("Public extraction provider unavailable.");
      const completion = completionSchema.parse(await response.json());
      const choice = completion.choices[0];
      if (!choice) throw new Error("Empty public extraction.");
      return { result: schema.parse(JSON.parse(choice.message.content)), model: completion.model };
    } catch {
      // Provider errors, refusal/truncation and invalid JSON all use the validated Claude fallback.
    }
  }
  await onProgress?.(
    "Using Claude Haiku for public extraction (context limit or provider fallback)…",
  );
  const fallback = await claudeJson(
    system,
    publicText,
    jsonSchema,
    originalKey,
    MODELS.publicExtractionFallback,
    onProgress,
  );
  return { result: schema.parse(fallback.result), model: fallback.model };
}
