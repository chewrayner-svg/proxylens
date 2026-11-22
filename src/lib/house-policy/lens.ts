import { DEFAULT_POLICY, RULES, PRESETS, type HousePolicy } from './policy';
export type LensKind = 'balanced' | 'founder' | 'strict' | 'custom';
const DESCRIPTIONS: Record<LensKind, string> = {
  balanced: 'Mainstream investor view. Standard governance best practice.',
  founder: 'Backs founders who deliver. Accepts founder control and a combined CEO/chair when returns beat peers; weighs key-person risk more heavily.',
  strict: 'Highest bar. Requires an independent chair, shorter director tenure, fewer outside boards and stronger say-on-pay support.',
  custom: 'Custom lens',
};
const KIND_BY_ID: Record<string, LensKind> = { default: 'balanced', owner: 'founder', strict: 'strict' };
export function lensKind(p: Pick<HousePolicy, 'id'>): LensKind { return KIND_BY_ID[p.id] ?? 'custom'; }
export function lensInfo(p: HousePolicy) { const kind = lensKind(p); return { kind, name: p.name, description: DESCRIPTIONS[kind], custom: kind === 'custom' }; }
export const LENS_PRESETS = PRESETS;

const yesNo = (v: number | undefined) => v === 1;
function thresholdText(id: string, key: string, v: number, base: number | undefined): string {
  const t: Record<string, string> = {
    'independence.minimum_pct': `Board independence minimum: ${v}%`,
    'independence.high_below_pct': `High-risk independence below ${v}%`,
    'chair.independent_chair_required': yesNo(v) ? 'Independent chair required' : 'Combined CEO/chair accepted with a lead independent director',
    'tenure.years': `Tenure flag after ${v} years`,
    'tenure.independent_only': yesNo(v) ? 'Tenure flag applies to independent directors only' : 'Tenure flag applies to all directors',
    'overboarding.non_exec_total_boards': `Outside boards limit: ${v}`,
    'overboarding.ceo_total_boards': `Sitting CEO boards limit: ${v}`,
    'attendance.minimum_pct': `Attendance concern below ${v}%`,
    'founder_control.maximum_pct': `Founder voting control limit: ${v}%`,
    'auditor_tenure.years': `Auditor tenure flag after ${v} years`,
    'non_audit_fees.maximum_pct': `Non-audit fees limit: ${v}% of audit fees`,
    'say_on_pay.medium_below_pct': `Say-on-pay concern below ${v}%`,
    'say_on_pay.high_below_pct': `Say-on-pay high risk below ${v}%`,
    'tsr.medium_lag_points': `TSR lag concern above ${v} points`,
    'tsr.high_lag_points': `TSR lag high risk above ${v} points`,
  };
  return t[`${id}.${key}`] ?? `${RULES.find(r => r.id === id)?.name ?? id}: ${key} ${base ?? '—'} → ${v}`;
}
/** Plain-English differences between a lens and Balanced, generated from the policy data. */
export function lensDifferences(p: HousePolicy, base: HousePolicy = DEFAULT_POLICY): string[] {
  const out: string[] = [];
  if (p.founder_friendly_when_outperforming !== base.founder_friendly_when_outperforming) out.push(p.founder_friendly_when_outperforming ? 'Founder control and combined CEO/chair accepted when verified returns beat peers' : 'No founder exception for outperformance');
  if (p.sector_profiles !== base.sector_profiles) out.push(p.sector_profiles ? 'Sector profiles on' : 'Sector profiles off');
  const tenureAll = p.rules['tenure']?.thresholds['independent_only'] === 0 && base.rules['tenure']?.thresholds['independent_only'] !== 0;
  for (const def of RULES) {
    const r = p.rules[def.id], b = base.rules[def.id]; if (!r || !b) continue;
    if (r.enabled !== b.enabled) { out.push(`${def.name}: ${r.enabled ? 'on' : 'off'}`); if (!r.enabled) continue; }
    if (r.severity !== b.severity) out.push(`${def.name}: ${r.severity} severity`);
    for (const [k, v] of Object.entries(r.thresholds)) {
      if (v === b.thresholds[k]) continue;
      if (def.id === 'tenure' && tenureAll && k === 'years') { out.push(`Tenure flag after ${v} years for all directors`); continue; }
      if (def.id === 'tenure' && tenureAll && k === 'independent_only' && r.thresholds['years'] !== b.thresholds['years']) continue;
      out.push(thresholdText(def.id, k, v, b.thresholds[k]));
    }
  }
  for (const [area, w] of Object.entries(p.weights)) if (w !== base.weights[area]) out.push(`${area} weight: ${w}% (Balanced ${base.weights[area] ?? 0}%)`);
  for (const g of ['A', 'B', 'C', 'D'] as const) if (p.grades[g] !== base.grades[g]) out.push(`Grade ${g} from ${p.grades[g]}`);
  for (const k of ['director', 'board', 'pay', 'auditor'] as const) {
    const add = p.votes[k].filter(x => !base.votes[k].includes(x)), rem = base.votes[k].filter(x => !p.votes[k].includes(x));
    const n = (id: string) => RULES.find(r => r.id === id)?.name ?? id;
    if (add.length) out.push(`${k[0]?.toUpperCase()}${k.slice(1)} votes also triggered by: ${add.map(n).join(', ')}`);
    if (rem.length) out.push(`${k[0]?.toUpperCase()}${k.slice(1)} votes no longer triggered by: ${rem.map(n).join(', ')}`);
  }
  if (p.votes.pay_minimum_severity !== base.votes.pay_minimum_severity) out.push(`Pay votes triggered from ${p.votes.pay_minimum_severity} severity`);
  return out;
}
