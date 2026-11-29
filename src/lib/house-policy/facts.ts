import { z } from 'zod';
import { normalizeQuote, verifyQuote } from '../engine/scoring';
import { numberInText } from '../engine/outcomes';
export const FACTS_VERSION = 3;
const fact = <T extends z.ZodTypeAny>(value: T) => z.object({ value: value.nullable(), evidence_quote: z.string(), page: z.number().int().nonnegative(), verified: z.boolean().optional() });
const bool = () => fact(z.boolean());
const num = () => fact(z.number().nonnegative());
export const factsSchema = z.object({
  directors: z.array(z.object({ name: z.string(), independent: bool(), tenure_years: num(), joined_year: num(), other_public_boards: num(), attendance_below_75: bool(), attendance_pct: num(), role: fact(z.string()), committee_chair_roles: fact(z.array(z.string())) })),
  ceo_is_chair: bool(), lead_independent_director: bool(), dual_class_or_super_voting: bool(), founder_voting_control_pct: num(), staggered_board: bool(), supermajority_requirements: bool(), poison_pill: bool(), shareholders_can_call_special_meeting: bool(), written_consent: bool(),
  auditor_tenure_years: num(), auditor_appointed_year: num(), audit_fee_usd: num(), audit_related_fee_usd: num(), tax_fee_usd: num(), other_fee_usd: num(), non_audit_fee_usd: num(), non_audit_fee_pct_of_audit_fee: num(), say_on_pay_support_pct: num(),
  tsr: fact(z.object({ company_tsr: z.number().nonnegative(), peer_group_tsr: z.number().nonnegative(), period_years: z.number().positive(), end_year: z.number().int(), peer_group: z.string() })),
  activist_campaign_or_settlement: bool(), succession_plan_disclosed: bool(), key_person_dependency: fact(z.enum(['high', 'medium', 'low'])),
  board_committees: fact(z.array(z.string())), incentive_metrics: fact(z.array(z.string())), risk_expert_named: bool(), cro_reports_to_board: bool(), incentive_risk_adjustment: bool(), regulatory_enforcement_action: bool(), major_safety_or_environmental_event: bool(),
  related_party_transactions: z.array(z.object({ description: fact(z.string()), amount_usd: num(), independent_directors_approved: bool() })),
  resolutions: z.array(z.object({ number: z.string(), type: z.enum(['director', 'pay', 'auditor', 'other']), director_names: z.array(z.string()), evidence_quote: z.string(), page: z.number().int().nonnegative(), verified: z.boolean().optional() })),
});
export type PublicFacts = z.infer<typeof factsSchema>;
export type EvidenceFact<T = unknown> = { value: T | null; evidence_quote: string; page: number; verified?: boolean | undefined };
export function verifiedValue<T>(f: EvidenceFact<T>): T | null { return f.verified ? f.value : null; }
export function verifyFacts(input: unknown, pages: string[], filingYear?: number): PublicFacts {
  const facts = factsSchema.parse(input);
  const normalized = pages.map(normalizeQuote);
  const walk = (v: unknown) => {
    if (!v || typeof v !== 'object') return;
    if ('evidence_quote' in v && 'page' in v) {
      const e = v as EvidenceFact;
      [e.verified, e.page] = verifyQuote(e.evidence_quote, e.page, normalized);
      if ('value' in e && e.value === null) e.verified = false;
      if (typeof e.value === 'number') e.verified = e.verified && numberInText(e.value, pages[e.page - 1] ?? '');
      if (e.value && typeof e.value === 'object' && 'company_tsr' in e.value) {
        const t = e.value as { company_tsr: number; peer_group_tsr: number; end_year: number };
        e.verified = e.verified && [t.company_tsr, t.peer_group_tsr, t.end_year].every(n => numberInText(n, pages[e.page - 1] ?? ''));
      }
    } else for (const child of Object.values(v)) walk(child);
  };
  walk(facts);
  if (filingYear) {
    for (const d of facts.directors) if (!d.tenure_years.verified && d.joined_year.verified && d.joined_year.value !== null && d.joined_year.value <= filingYear) d.tenure_years = { ...d.joined_year, value: filingYear - d.joined_year.value };
    if (!facts.auditor_tenure_years.verified && facts.auditor_appointed_year.verified && facts.auditor_appointed_year.value !== null && facts.auditor_appointed_year.value <= filingYear) facts.auditor_tenure_years = { ...facts.auditor_appointed_year, value: filingYear - facts.auditor_appointed_year.value };
  }
  const feeParts = [facts.audit_related_fee_usd, facts.tax_fee_usd, facts.other_fee_usd];
  if (!facts.non_audit_fee_usd.verified && feeParts.every(f => f.verified && f.value !== null)) {
    const first = feeParts[0];
    if (first) { const allValues = feeParts.map(f => f.value ?? 0); const evidence = feeParts.find(f => allValues.every(n => numberInText(n, f.evidence_quote)));
      if (evidence && feeParts.every(f => f.page === first.page) && verifyQuote(evidence.evidence_quote,evidence.page,normalized)[0]) facts.non_audit_fee_usd={...evidence,value:allValues.reduce((a,b)=>a+b,0),verified:true};
    }
  }
  if (!facts.non_audit_fee_pct_of_audit_fee.verified && facts.audit_fee_usd.verified && facts.non_audit_fee_usd.verified && facts.audit_fee_usd.value && facts.non_audit_fee_usd.value !== null) facts.non_audit_fee_pct_of_audit_fee = { ...facts.non_audit_fee_usd, value: Math.round(10000 * facts.non_audit_fee_usd.value / facts.audit_fee_usd.value) / 100 };
  return facts;
}
export function factCitationCounts(facts: PublicFacts) {
  const citations: EvidenceFact[] = [];
  const walk = (v: unknown) => { if (!v || typeof v !== 'object') return; if ('evidence_quote' in v && 'page' in v) { const e = v as EvidenceFact; if (e.evidence_quote) citations.push(e); } else Object.values(v).forEach(walk); };
  walk(facts);
  return { total: citations.length, verified: citations.filter(c => c.verified).length };
}
/** Facts from version 2 onward share every rule input except the v3 sector facts, which default to unverified. */
export const MIN_COMPATIBLE_FACTS_VERSION = 2;
export const V3_ONLY_FACTS = ['board_committees', 'incentive_metrics', 'risk_expert_named', 'cro_reports_to_board', 'incentive_risk_adjustment', 'regulatory_enforcement_action', 'major_safety_or_environmental_event'] as const;
export function factsCompatible(meta: { version: number } | undefined) { return !meta || meta.version >= MIN_COMPATIBLE_FACTS_VERSION; }
export function withV3Defaults(facts: PublicFacts): PublicFacts {
  const out = { ...facts } as Record<string, unknown>;
  for (const k of V3_ONLY_FACTS) if (!out[k]) out[k] = { value: null, evidence_quote: '', page: 0, verified: false };
  return out as PublicFacts;
}
/** Only financials/industrial sector rules need v3 facts, so only they justify a paid re-extraction. */
export function needsFactsUpgrade(meta: { version: number } | undefined, sector: string | undefined) {
  if (meta?.version === FACTS_VERSION) return false;
  if (!meta || meta.version < MIN_COMPATIBLE_FACTS_VERSION) return true;
  return sector === 'financials' || sector === 'industrial';
}
