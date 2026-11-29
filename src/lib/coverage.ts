import type { Report } from './report-types';
import type { PublicFacts } from './house-policy/facts';

export type ScoreCoverage = { assessed: number; total: number; provisional: boolean; assessed_areas: string[] };

/** Explicit false, zero and verified empty lists are observations; null is not. */
export function hasVerifiedFacts(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if ('verified' in value && 'value' in value) return value.verified === true && value.value !== null && value.value !== undefined;
  return Object.values(value).some(hasVerifiedFacts);
}

const AREA_FACTS: Record<string, readonly (keyof PublicFacts)[]> = {
  Board: ['directors', 'ceo_is_chair', 'lead_independent_director', 'board_committees'],
  Pay: ['incentive_metrics'],
  Control: ['founder_voting_control_pct', 'dual_class_or_super_voting', 'staggered_board', 'supermajority_requirements', 'poison_pill', 'shareholders_can_call_special_meeting', 'written_consent'],
  'Key person': ['key_person_dependency', 'succession_plan_disclosed'],
  'Outcomes & board effectiveness': ['tsr', 'say_on_pay_support_pct', 'activist_campaign_or_settlement'],
  Conflicts: ['related_party_transactions'],
  Audit: ['auditor_tenure_years', 'auditor_appointed_year', 'audit_fee_usd', 'audit_related_fee_usd', 'tax_fee_usd', 'other_fee_usd', 'non_audit_fee_usd', 'non_audit_fee_pct_of_audit_fee'],
  Responsiveness: [],
  'Risk oversight': ['board_committees', 'risk_expert_named', 'cro_reports_to_board', 'incentive_metrics', 'incentive_risk_adjustment', 'regulatory_enforcement_action'],
  'Safety & operations': ['board_committees', 'incentive_metrics', 'major_safety_or_environmental_event'],
};

export function assessedPublicAreas(report: Report, facts: PublicFacts | undefined, triggered: { category: string; severity: string; verified?: boolean }[]): Set<string> {
  const areas = new Set<string>();
  if (facts) for (const [area, keys] of Object.entries(AREA_FACTS)) if (keys.some(k => hasVerifiedFacts(facts[k]))) areas.add(area);
  // Original verified findings remain evidence even when a lens disables a rule.
  for (const flag of report.flags) if (flag.verified) areas.add(flag.category);
  for (const flag of triggered) if (flag.severity !== 'positive' || flag.verified) areas.add(flag.category);
  const outcomes = report.outcomes;
  if (outcomes?.tsr?.verified || outcomes?.say_on_pay?.verified || outcomes?.activism.some(x => x.verified)) areas.add('Outcomes & board effectiveness');
  return areas;
}

/** Use the existing area scores and weights; only the averaging denominator changes. */
export function applyCoverage(by: Record<string, number>, weights: Record<string, number>, assessed: Set<string>) {
  const active = Object.keys(weights).filter(c => (weights[c] ?? 0) > 0);
  const scored = active.filter(c => assessed.has(c));
  const denominator = scored.reduce((sum, c) => sum + (weights[c] ?? 0), 0);
  const raw = denominator ? scored.reduce((sum, c) => sum + (by[c] ?? 100) * (weights[c] ?? 0), 0) / denominator : 0;
  const coverage: ScoreCoverage = { assessed: scored.length, total: active.length, provisional: scored.length * 2 < active.length, assessed_areas: scored };
  return { raw, coverage, by_category: Object.fromEntries(scored.map(c => [c, by[c] ?? 100])) };
}