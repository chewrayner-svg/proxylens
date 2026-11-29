import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({
  ticker: z.string().regex(/^[A-Z0-9.\-]{1,12}$/),
  seeds: z.array(z.object({ id: z.string().max(8), flag: z.string().min(5).max(1500) })).min(1).max(4),
});

export const Route = createFileRoute("/api/agent-run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response(JSON.stringify({ error: "Invalid request" }), { status: 400 });
        const secUserAgent = process.env["SEC_USER_AGENT"];
        const deepseekKey = process.env["DEEPSEEK_API_KEY"] || process.env["Deepseek_API"];
        const anthropicKey = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
        if (!secUserAgent) return new Response(JSON.stringify({ error: "SEC access is not configured" }), { status: 503 });
        const { runAgentStream } = await import("@/lib/agent-run.server");
        const enc = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            const emit = (line: unknown) => controller.enqueue(enc.encode(JSON.stringify(line) + "\n"));
            try {
              const result = await runAgentStream(parsed.data.ticker, parsed.data.seeds, { secUserAgent, deepseekKey, anthropicKey }, emit);
              emit({ kind: "result", result });
            } catch (e) {
              console.error("agent-run failed", e);
              emit({ kind: "error", message: "The research agent could not finish this run." });
            } finally {
              controller.close();
            }
          },
        });
        return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
      },
    },
  },
});
