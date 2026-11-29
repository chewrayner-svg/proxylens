export type Severity = "high" | "medium" | "low" | "positive";
export type Guidance = "For" | "Against" | "Case by case";
export interface Director { name: string; role: string; independent: boolean; tenure_years: number; other_public_boards: number; note: string }
export interface Flag { category: string; severity: Severity; title: string; explanation: string; policy_rule: string; evidence_quote: string; page: number; verified: boolean }
export interface Proposal { number: string; title: string; board_recommendation: string; guidance: Guidance; rationale: string; page: number }
export interface OutcomeEvidence { evidence_quote: string; page: number; verified?: boolean }
export interface Outcomes {
  tsr: (OutcomeEvidence & { company_tsr: number; peer_group_tsr: number; period_years: number; end_year: number; peer_group: string }) | null;
  activism: (OutcomeEvidence & { description: string })[];
  say_on_pay: (OutcomeEvidence & { support_pct: number; year: number }) | null;
}
export interface Report {
  facts_pending_at?: string;
  facts?: import("./house-policy/facts").PublicFacts;
  facts_meta?: { version: number; model: string; seconds: number; citations_verified: number; citations_total: number };
  company_summary: string;
  board: { ceo_is_chair: boolean; has_lead_independent_director: boolean; directors: Director[] };
  pay: { ceo_name: string; ceo_total_pay_usd: number; summary: string };
  key_person: { person: string; dependency_level: "high" | "medium" | "low"; succession_plan_disclosed: boolean; summary: string; evidence_quote: string; page: number; verified: boolean };
  flags: Flag[];
  proposals: Proposal[];
  outcomes?: Outcomes;
  score: { overall: number; grade: string; weights: Record<string, number>; by_category: Record<string, number>; coverage?: import('./coverage').ScoreCoverage; board_independence_pct: number; directors_total: number; directors_independent: number };
  meta: { company: string; ticker: string; form: string; filing_date: string; url: string; pages: number; model: string; seconds: number; citations_verified: number; citations_total: number; scoring_version?: number; source_type?: import("./engine/sources").SourceType; source_label?: string; incorporation?: string; exchange?: string; sector?: import("./engine/sector").Sector; sic?: number | null; sic_description?: string };
  policy: { name: string; rule: string }[];
}
