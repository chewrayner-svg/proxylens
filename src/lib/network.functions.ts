import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import type { Network } from "./network/types";
export const buildNetwork = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        rebuild: z.boolean().optional(),
        ticker: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z][A-Z0-9.\-]{0,9}$/),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const key = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
    const deepseekKey = process.env["DEEPSEEK_API_KEY"] || process.env["Deepseek_API"];
    const agent = process.env["SEC_USER_AGENT"];
    const chKey = process.env["COMPANIES_HOUSE_API_KEY"] || process.env["Company_house_API"] || process.env["company_house_API"];
    if (!key || (!agent && !data.ticker.startsWith("GB")))
      throw new Error("The second Anthropic key and SEC_USER_AGENT are required for map extraction.");
    if (data.ticker.startsWith("X-")) throw new Error("Maps for uploaded reports are built when the report is uploaded.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: report } = await supabaseAdmin
      .from("reports")
      .select("ticker")
      .eq("ticker", data.ticker)
      .eq("status", "done")
      .maybeSingle();
    if (!report && !["TSLA", "NVDA"].includes(data.ticker))
      throw new Error("Analyse this company’s public proxy report before building map data.");
    const { buildCompanyNetwork } = await import("./network/build.server");
    return buildCompanyNetwork(data.ticker, key, agent ?? "", deepseekKey, data.rebuild ?? false, chKey ? { chKey } : {});
  });
export const getNetwork = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Public map storage is not configured.");
  const publicClient = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  async function all(
    table:
      "network_people" | "network_orgs" | "network_edges" | "director_votes" | "network_builds",
  ) {
    const rows: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await publicClient
        .from(table)
        .select("*")
        .order(table === "network_builds" ? "ticker" : table === "director_votes" ? "ticker" : "id")
        .range(offset, offset + 999);
      if (error) throw new Error("Unable to load public map data.");
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }
  const [people, orgs, edges, votes, builds] = await Promise.all([
    all("network_people"),
    all("network_orgs"),
    all("network_edges"),
    all("director_votes"),
    all("network_builds"),
  ]);
  return { people, orgs, edges, votes, builds } as Network;
});
