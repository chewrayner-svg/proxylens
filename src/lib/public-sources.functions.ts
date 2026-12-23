import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { analysisState } from "./analysis-state";
import { uploadId } from "./engine/sources";
import { SCORING_VERSION } from "./engine/scoring";

export type SearchHit = { id: string; ticker: string; name: string; source: string };

export const searchPublicCompanies = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ query: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data }): Promise<SearchHit[]> => {
    const q = data.query.toUpperCase();
    const agent = process.env["SEC_USER_AGENT"];
    const chKey = process.env["COMPANIES_HOUSE_API_KEY"] || process.env["Company_house_API"] || process.env["company_house_API"];
    const sec = (async () => {
      if (!agent) return [];
      const { secTickers } = await import("./engine/sources.server");
      const rows = await secTickers(agent);
      const scored = rows.flatMap((r) => {
        const t = r.ticker.toUpperCase(), n = r.name.toUpperCase();
        const rank = t === q ? 0 : t.startsWith(q) ? 1 : n.startsWith(q) ? 2 : q.length > 2 && n.includes(q) ? 3 : -1;
        return rank < 0 ? [] : [{ rank, r }];
      });
      scored.sort((a, b) => a.rank - b.rank || a.r.ticker.length - b.r.ticker.length);
      return scored.slice(0, 8).map(({ r }) => ({ id: r.ticker.toUpperCase(), ticker: r.ticker.toUpperCase(), name: r.name, source: `${r.exchange || "US"} · SEC` }));
    })().catch(() => []);
    const uk = (async () => {
      if (!chKey || q.length < 3) return [];
      const r = await fetch(`https://api.company-information.service.gov.uk/search/companies?q=${encodeURIComponent(data.query)}&items_per_page=30`, {
        headers: { Authorization: "Basic " + btoa(chKey + ":") }, redirect: "manual",
      });
      if (!r.ok) return [];
      const j = (await r.json()) as { items?: { company_number: string; title: string; company_type?: string; company_status?: string }[] };
      return (j.items ?? []).filter((i) => i.company_type === "plc" && i.company_status === "active").slice(0, 5)
        .map((i) => ({ id: "GB" + i.company_number.toUpperCase(), ticker: i.company_number, name: i.title, source: "UK plc · Companies House" }));
    })().catch(() => []);
    const [a, b] = await Promise.all([sec, uk]);
    return [...a, ...b];
  });

/** Analyse a user-uploaded annual report with the public-company policy and save it as a public report. */
export const analyseUploadedReport = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    company: z.string().trim().min(2).max(120),
    pages: z.array(z.string().max(60000)).min(1).max(600),
  }).parse(d))
  .handler(async ({ data }) => {
    const key = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    const deepseekKey = process.env["DEEPSEEK_API_KEY"] || process.env["Deepseek_API"];
    if (!key) throw new Error("The second Anthropic key is not configured.");
    const id = await uploadId(data.company, data.pages);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error: readError } = await supabaseAdmin.from("reports").select("status, updated_at").eq("ticker", id).maybeSingle();
    if (readError) throw new Error("Unable to read the analysis status. Please try again.");
    // A finished upload is never cleared or re-analysed; only failed or stalled runs may restart.
    const state = analysisState(row);
    if (state !== "restart") return { id, status: state };
    const initial = { ticker: id, status: "running", message: "Reading the uploaded annual report...", report: null, filing_url: null };
    const claim = row
      ? await supabaseAdmin.from("reports").update(initial).eq("ticker", id).eq("updated_at", row.updated_at).select("updated_at").maybeSingle()
      : await supabaseAdmin.from("reports").insert(initial).select("updated_at").maybeSingle();
    if (claim.error || !claim.data) return { id, status: "running" as const };
    let version = claim.data.updated_at;
    const set = async (patch: { status?: string; message: string; report?: unknown }) => {
      const { data: saved } = await supabaseAdmin.from("reports").update({ status: "running", ...patch } as never)
        .eq("ticker", id).eq("updated_at", version).select("updated_at").maybeSingle();
      if (!saved) throw new Error("This analysis was replaced by a newer run.");
      version = saved.updated_at;
    };
    try {
      const { selectGovernancePages, sourceLabel } = await import("./engine/sources");
      const { analyse } = await import("./engine/analyzer.server");
      const date = new Date().toISOString().slice(0, 10);
      const filing = {
        company: data.company, ticker: id, cik: "", form: "Annual report (uploaded)", filing_date: date, url: "",
        pages: selectGovernancePages(data.pages, "upload"), source_type: "upload" as const,
        source_label: sourceLabel("upload", "Annual report", date),
      };
      const report = await analyse(filing, key, (m) => set({ message: m }), key);
      if (report.meta.scoring_version !== SCORING_VERSION) throw new Error("Scoring version mismatch.");
      await set({ status: "done", message: "Analysis complete", report });
      const { buildCompanyNetwork } = await import("./network/build.server");
      await buildCompanyNetwork(id, key, "", deepseekKey, true, { filing }).catch((e: unknown) =>
        console.error("Uploaded report map failed", e instanceof Error ? e.message : e));
      return { id, status: "done" as const };
    } catch (e) {
      const message = e instanceof Error ? e.message : "The analysis failed.";
      await set({ status: "error", message }).catch(() => undefined);
      return { id, status: "error" as const, message };
    }
  });
