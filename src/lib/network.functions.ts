import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { publicClient } from "./public-client";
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
          .regex(/^[A-Z][A-Z0-9.-]{0,9}$/),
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
  const client = publicClient();
  async function all(
    table:
      "network_people" | "network_orgs" | "network_edges" | "director_votes" | "network_builds",
  ) {
    const rows: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await client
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
/** One company's records only, so a report page does not download the whole map. */
export const getCompanyNetwork = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.-]{0,9}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    const client = publicClient();
    const [edges, votes] = await Promise.all([
      client.from("network_edges").select("*").eq("company_ticker", data.ticker).eq("current", true).order("id"),
      client.from("director_votes").select("*").eq("ticker", data.ticker),
    ]);
    if (edges.error || votes.error) throw new Error("Unable to load public map data.");
    const ids = (type: "person" | "org") => [
      ...new Set(
        edges.data.flatMap((e) => [
          ...(e.source_type === type ? [e.source_id] : []),
          ...(e.target_type === type ? [e.target_id] : []),
        ]),
      ),
    ];
    async function named(table: "network_people" | "network_orgs", wanted: string[]) {
      const rows: unknown[] = [];
      // Short batches keep the request address within its length limit.
      for (let i = 0; i < wanted.length; i += 100) {
        const { data: found, error } = await client.from(table).select("*").in("id", wanted.slice(i, i + 100));
        if (error) throw new Error("Unable to load public map data.");
        rows.push(...found);
      }
      return rows;
    }
    const [people, orgs] = await Promise.all([
      named("network_people", ids("person")),
      named("network_orgs", ids("org")),
    ]);
    return { people, orgs, edges: edges.data, votes: votes.data, builds: [] } as unknown as Network;
  });
