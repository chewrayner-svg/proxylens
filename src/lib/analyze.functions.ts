import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { analysisState, missingConfiguration } from "./analysis-state";
import { UK_ID, UPLOAD_ID } from "./engine/sources";

export const startAnalysis = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        ticker: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z][A-Z0-9.\-]{0,9}$/),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { ticker } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error: readError } = await supabaseAdmin
      .from("reports")
      .select("status, updated_at, report")
      .eq("ticker", ticker)
      .maybeSingle();
    if (readError) throw new Error("Unable to read the analysis status. Please try again.");
    // Cache hit: a finished report is never re-analysed automatically, whatever its version.
    const state = row?.status === "done" ? "done" : analysisState(row);
    if (state !== "restart") return { status: state };
    // Secrets are injected at request time, including in the published deployment.
    const secUserAgent = process.env["SEC_USER_AGENT"];
    const anthropicKey = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    const secondKey = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    const deepseekKey = process.env["DEEPSEEK_API_KEY"] || process.env["Deepseek_API"];
    const chKey = process.env["COMPANIES_HOUSE_API_KEY"] || process.env["Company_house_API"] || process.env["company_house_API"];
    const isUk = UK_ID.test(ticker);
    if (UPLOAD_ID.test(ticker)) return { status: "error" as const, message: "This report was created from an uploaded annual report. Upload the document again to create a new report." };
    const configError = missingConfiguration({
      ...(secUserAgent || isUk ? { secUserAgent: secUserAgent ?? "uk" } : {}),
      ...(anthropicKey ? { anthropicKey } : {}),
    });
    const initial = {
      ticker,
      status: "running",
      message: isUk ? "Finding the annual report at Companies House..." : "Finding the best governance filing on SEC EDGAR...",
      report: null,
      filing_url: null,
    };
    // Compare-and-swap prevents two users/retries from starting the same paid analysis.
    const claim = row
      ? await supabaseAdmin
          .from("reports")
          .update(initial)
          .eq("ticker", ticker)
          .eq("updated_at", row.updated_at)
          .select("updated_at")
          .maybeSingle()
      : await supabaseAdmin.from("reports").insert(initial).select("updated_at").maybeSingle();
    if (claim.error?.code === "23505" || (!claim.error && !claim.data))
      return { status: "running" as const };
    if (claim.error || !claim.data)
      throw new Error("Unable to start the analysis. Please try again.");
    let version = claim.data.updated_at;
    const set = async (patch: {
      status?: string;
      message: string;
      report?: unknown;
      filing_url?: string;
    }) => {
      const { data: saved, error } = await supabaseAdmin
        .from("reports")
        .update({ status: "running", ...patch } as never)
        .eq("ticker", ticker)
        .eq("updated_at", version)
        .select("updated_at")
        .maybeSingle();
      if (error) throw new Error("Unable to save analysis progress. Please try again.");
      if (!saved) throw new Error("This analysis was replaced by a newer run.");
      version = saved.updated_at;
    };
    if (configError || (!secUserAgent && !isUk) || (isUk && !chKey) || !anthropicKey || !secondKey) {
      const message = configError ?? "The second Anthropic key is not configured.";
      await set({ status: "error", message });
      return { status: "error" as const, message };
    }
    try {
      const { fetchGovernanceSource } = await import("./engine/sources.server");
      const { analyseMain, addFacts } = await import("./engine/analyzer.server");
      const filing = await fetchGovernanceSource(ticker, { ...(secUserAgent ? { agent: secUserAgent } : {}), ...(chKey ? { chKey } : {}) }, (m) => set({ message: m }));
      await set({
        message: `Reading the ${filing.form} (${filing.pages.filter(Boolean).length} relevant pages)...`,
        ...(filing.url.startsWith("https://www.sec.gov/") ? { filing_url: filing.url } : {}),
      });
      const main = await analyseMain(filing, anthropicKey, (m) => set({ message: m }), secondKey);
      // Show the main report immediately; the facts claim marker stops a duplicate facts upgrade meanwhile.
      const early = { ...main, facts_pending_at: new Date().toISOString() };
      await set({ status: "done", message: "Analysis complete", report: early, ...(filing.url.startsWith("https://www.sec.gov/") ? { filing_url: filing.url } : {}) });
      const { buildCompanyNetwork } = await import("./network/build.server");
      // Facts and the relationship map run side by side; neither may undo the saved report.
      await Promise.all([
        addFacts(filing, secondKey, main)
          .then((report) => set({ status: "done", message: "Analysis complete", report }))
          .catch(async (error: unknown) => {
            console.error("Fact extraction failed after report completion", error instanceof Error ? error.message : "Unknown facts error");
            await set({ status: "done", message: "Analysis complete", report: main }).catch(() => {});
          }),
        buildCompanyNetwork(ticker, anthropicKey, secUserAgent ?? "", deepseekKey, false, { ...(chKey ? { chKey } : {}), filing }).catch(
          (error: unknown) => {
            console.error(
              "Relationship map extraction failed after report completion",
              error instanceof Error ? error.message : "Unknown map error",
            );
          },
        ),
      ]);
      return { status: "done" as const };
    } catch (e) {
      const message = e instanceof Error ? e.message : "The analysis failed. Please try again.";
      await set({ status: "error", message });
      return { status: "error" as const, message };
    }
  });
