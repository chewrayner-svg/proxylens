import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
const evidence = { evidence_quote: z.string(), page: z.number().int() };
export const extractionSchema = z.object({
  people: z.array(
    z.object({
      name: z.string(),
      roles_at_company: z.array(z.string()),
      is_executive: z.boolean(),
      independent: z.boolean(),
      tenure_since_year: z.number().int(),
      ...evidence,
      role_evidence: z.array(z.object({ role: z.string(), ...evidence })),
      other_affiliations: z.array(
        z.object({ organisation: z.string(), role: z.string(), current: z.boolean(), ...evidence }),
      ),
    }),
  ),
  family_relationships: z.array(
    z.object({ person_a: z.string(), person_b: z.string(), relationship: z.string(), ...evidence }),
  ),
  related_party_transactions: z.array(
    z.object({
      person: z.string(),
      counterparty_organisation: z.string(),
      amount_usd: z.number(),
      description: z.string(),
      ...evidence,
    }),
  ),
  major_holders: z.array(z.object({ holder_name: z.string(), percent: z.number(), ...evidence })),
});
export const electionSchema = z.object({
  elections: z.array(
    z.object({
      year: z.number().int(),
      director: z.string(),
      votes_for: z.number().int().nonnegative(),
      votes_against: z.number().int().nonnegative(),
      abstentions: z.number().int().nonnegative(),
      broker_non_votes: z.number().int().nonnegative(),
      ...evidence,
    }),
  ),
});
export function providerSchema(schema: z.ZodTypeAny) {
  const { $schema, ...json } = zodToJsonSchema(schema, { $refStrategy: "none" });
  // Provider schemas cannot express numerical/string bounds; application validation retains them.
  function strip(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v)
          .filter(
            ([k]) =>
              !["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"].includes(k),
          )
          .map(([k, x]) => [k, strip(x)]),
      );
    return v;
  }
  return strip(json);
}
export type Extraction = z.infer<typeof extractionSchema>;
export type Election = z.infer<typeof electionSchema>["elections"][number];
export const EDGE_TYPES = [
  "director_of",
  "executive_of",
  "committee_member_of",
  "affiliated_with",
  "family_of",
  "related_party_with",
  "major_holder_of",
] as const;
export type EdgeType = (typeof EDGE_TYPES)[number];
export type Entity = { id: string; name: string; normalised_name: string };
export type Org = Entity & { ticker: string | null };
export type Edge = {
  id: string;
  source_type: "person" | "org";
  source_id: string;
  target_type: "person" | "org";
  target_id: string;
  edge_type: EdgeType;
  label: string;
  current: boolean;
  evidence_quote: string;
  page: number;
  filing_url: string;
  verified: boolean;
  company_ticker: string;
};
export type Vote = {
  ticker: string;
  person_id: string;
  year: number;
  for: number;
  against: number;
  abstain: number;
  broker_non_votes: number;
  support_pct: number | null;
  filing_url: string;
  verified: boolean;
  evidence_quote: string;
  page: number;
};
export type BuildMeta = {
  source: "sec-edgar";
  company: string;
  model: string;
  filing_url: string;
  filing_date: string;
  citations_total: number;
  citations_verified: number;
  seconds: number;
  proxy_complete: boolean;
  people_details: Extraction["people"];
  vote_filings: { url: string; date: string; year: number }[];
  vote_completed: string[];
  vote_errors: Record<string, string>;
  vote_models?: Record<string, string>;
  votes_verified: number;
  votes_total: number;
  warnings: string[];
};
export type Build = {
  ticker: string;
  status: string;
  message: string | null;
  updated_at: string;
  metadata: BuildMeta | Record<string, never>;
};
export type Network = {
  people: Entity[];
  orgs: Org[];
  edges: Edge[];
  votes: Vote[];
  builds: Build[];
};
export type Conflict = {
  id: string;
  rule: string;
  severity: "high" | "medium" | "low";
  explanation: string;
  node_ids: string[];
  edge_ids: string[];
};
