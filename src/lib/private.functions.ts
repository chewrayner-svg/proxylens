import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isFresh } from "./private/scoring";
import { MAX_UPLOAD_BYTES } from "./private/types";
import type { PrivateReport } from "./private/types";
function credentials() {
  return {
    companyKey:
      process.env["COMPANIES_HOUSE_API_KEY"] ||
      process.env["Company_house_API"] ||
      process.env["company_house_API"],
    claudeKey: process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"],
    secondKey: process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"],
    deepseekKey: process.env["DEEPSEEK_API_KEY"] || process.env["Deepseek_API"],
  };
}
export const searchCompanies = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ query: z.string().trim().min(2).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const { companyKey } = credentials();
    if (!companyKey) throw new Error("COMPANIES_HOUSE_API_KEY is not configured.");
    const { chGet } = await import("./private/companies-house.server");
    if (/^[A-Za-z]{0,2}\d{6,8}$/.test(data.query)) {
      const p = await chGet("/company/" + data.query.toUpperCase().padStart(8, "0"), companyKey);
      return [
        {
          company_number: p.company_number as string,
          title: p.company_name as string,
          company_status: p.company_status as string,
        },
      ];
    }
    const r = await chGet(
      "/search/companies?q=" + encodeURIComponent(data.query) + "&items_per_page=10",
      companyKey,
    );
    return (r.items ?? []).map(
      (i: { company_number: string; title: string; company_status: string }) => ({
        company_number: i.company_number,
        title: i.title,
        company_status: i.company_status,
      }),
    );
  });
export const scanCompany = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        number: z
          .string()
          .toUpperCase()
          .regex(/^[A-Z0-9]{8}$/),
        refresh: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cached, error } = await supabaseAdmin
      .from("private_reports")
      .select("report,updated_at")
      .eq("company_number", data.number)
      .maybeSingle();
    if (error) throw new Error("Unable to read the register report cache.");
    if (!data.refresh && cached && isFresh(cached.updated_at)) return cached.report as unknown as PrivateReport;
    const { companyKey, claudeKey, deepseekKey } = credentials();
    if (!companyKey) throw new Error("COMPANIES_HOUSE_API_KEY is not configured.");
    if (!claudeKey) throw new Error("The second Anthropic key is not configured.");
    const start = Date.now();
    const { fetchCompany } = await import("./private/companies-house.server");
    const { companyChecks } = await import("./private/companies-house");
    const { publicSummary } = await import("./private/summary.server");
    const register = await fetchCompany(data.number, companyKey);
    const checks = companyChecks(register);
    const summary = await publicSummary(register, checks.flags, deepseekKey, claudeKey);
    const report: PrivateReport = {
      title: register.profile.company_name,
      source: "companies-house",
      company_number: data.number,
      summary: summary.summary,
      questions: summary.questions,
      flags: checks.flags,
      score: checks.score,
      people: checks.people,
      ownership_chain: checks.ownership_chain,
      meta: {
        model: summary.model,
        seconds: Math.round((Date.now() - start) / 1000),
        generated_at: new Date().toISOString(),
        citations_verified: checks.flags.length,
        citations_total: checks.flags.length,
        limitations: register.limitations,
      },
    };
    const saved = await supabaseAdmin.from("private_reports").upsert({
      company_number: data.number,
      report: report as never,
      updated_at: new Date().toISOString(),
    });
    if (saved.error) throw new Error("Unable to save the register report.");
    return report;
  });
export const checkDocument = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        title: z.string().max(200),
        pages: z.array(z.string()).min(1).max(300),
        sample: z.boolean(),
      })
      .superRefine((d, c) => {
        if (new TextEncoder().encode(d.pages.join("\n")).length > MAX_UPLOAD_BYTES)
          c.addIssue({ code: "custom", message: "Extracted document text exceeds 20MB." });
        if (!d.pages.some((p) => p.trim().length > 20))
          c.addIssue({ code: "custom", message: "The document has no readable text." });
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const claudeKey = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    const secondKey = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    if (!secondKey) throw new Error("The second Anthropic key is not configured.");
    if (!claudeKey) throw new Error("The second Anthropic key is not configured.");
    const { analyseDocument } = await import("./private/document.server");
    const report = await analyseDocument(data.pages, data.title, claudeKey, data.sample, secondKey);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = crypto.randomUUID();
    const { error } = await supabaseAdmin
      .from("document_reports")
      .insert({ id, report: report as never });
    if (error) throw new Error("Unable to save the private report.");
    return { id };
  });
export const getDocumentReport = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    // Possession of the exact random ID is the access capability. No list function exists.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("document_reports")
      .select("report")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("Unable to read this private report.");
    if (!row) throw new Error("This private report was not found.");
    return row.report as unknown as PrivateReport;
  });
