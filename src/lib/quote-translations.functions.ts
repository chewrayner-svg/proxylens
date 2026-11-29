import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const translateReportQuotes = createServerFn({ method: "POST" })
  .inputValidator((d) => z.discriminatedUnion("source", [
    z.object({ source: z.literal("public"), id: z.string().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/) }),
    z.object({ source: z.literal("private"), id: z.string().uuid() }),
  ]).parse(d))
  .handler(async ({ data }) => {
    const key = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    if (!key) throw new Error("Quote translation is unavailable: the second Anthropic key is not configured.");
    let report: unknown;
    if (data.source === "private") {
      // Exact random capability ID authorizes this one report, never a list.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: row, error } = await supabaseAdmin.from("document_reports").select("report").eq("id", data.id).maybeSingle();
      if (error || !row) throw new Error("This private report was not found.");
      report = row.report;
    } else {
      const { createClient } = await import("@supabase/supabase-js");
      const url = process.env["SUPABASE_URL"];
      const publishable = process.env["SUPABASE_PUBLISHABLE_KEY"];
      if (!url || !publishable) throw new Error("Public report reading is unavailable.");
      const client = createClient(url, publishable, {
        auth: { persistSession: false },
        global: { fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (publishable.startsWith("sb_") && headers.get("Authorization") === `Bearer ${publishable}`) headers.delete("Authorization");
          headers.set("apikey", publishable);
          return fetch(input, { ...init, headers });
        } },
      });
      const { data: row, error } = await client.from("reports").select("report").eq("ticker", data.id).eq("status", "done").maybeSingle();
      if (error || !row) throw new Error("This public report was not found.");
      report = row['report'];
    }
    const { translateEvidence } = await import("./quote-translations.server");
    return translateEvidence(report, key, data.source === "public" ? data.id : undefined);
  });