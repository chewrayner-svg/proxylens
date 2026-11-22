import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const STALE_MS = 10 * 60 * 1000; // a 'running' row older than this is assumed abandoned and may be restarted

export const startAnalysis = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { ticker } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("reports").select("status, updated_at").eq("ticker", ticker).maybeSingle();
    if (row?.status === "done") return { status: "done" as const };
    if (row?.status === "running" && Date.now() - new Date(row.updated_at).getTime() < STALE_MS) return { status: "running" as const };

    const set = async (patch: { status?: string; message: string; report?: unknown; filing_url?: string }) => {
      await supabaseAdmin.from("reports").upsert({ ticker, status: "running", ...patch } as never);
    };
    await set({ message: "Finding the filing on SEC EDGAR..." });

    const job = (async () => {
      try {
        const { fetchLatestProxy } = await import("./engine/edgar.server");
        const { analyse } = await import("./engine/analyzer.server");
        const filing = await fetchLatestProxy(ticker, (m) => set({ message: m }));
        await set({ message: `Reading the proxy statement (${filing.pages.length} pages)...`, filing_url: filing.url });
        const report = await analyse(filing, (m) => set({ message: m }));
        await set({ status: "done", message: "Analysis complete", report, filing_url: filing.url });
      } catch (e) {
        await set({ status: "error", message: e instanceof Error ? e.message : String(e) });
      }
    })();
    // Keep the worker alive for the background job where the runtime supports it; otherwise
    // the caller's open request keeps it running (the browser does not wait on this response).
    const g = globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } };
    if (g.EdgeRuntime?.waitUntil) { g.EdgeRuntime.waitUntil(job); return { status: "running" as const }; }
    await job;
    return { status: "finished" as const };
  });
