import { z } from 'zod';
import { CATEGORIES, WEIGHTS, RISK_CATEGORY, SAFETY_CATEGORY } from '../engine/scoring';
export const RULES = [
  { id: 'independence', name: 'Board independence', area: 'Board', thresholds: { minimum_pct: 67, high_below_pct: 50 }, severity: 'medium' },
  { id: 'chair', name: 'CEO / chair separation', area: 'Board', thresholds: { independent_chair_required: 0 }, severity: 'medium' },
  { id: 'tenure', name: 'Director tenure', area: 'Board', thresholds: { years: 12, independent_only: 1 }, severity: 'medium' },
  { id: 'overboarding', name: 'Overboarding', area: 'Board', thresholds: { non_exec_total_boards: 4, ceo_total_boards: 2 }, severity: 'medium' },
  { id: 'attendance', name: 'Meeting attendance', area: 'Board', thresholds: { minimum_pct: 75 }, severity: 'high' },
  { id: 'founder_control', name: 'Founder voting control', area: 'Control', thresholds: { maximum_pct: 50 }, severity: 'medium' },
  ...['dual_class', 'staggered', 'supermajority', 'poison_pill', 'special_meeting', 'written_consent'].map((id, i) => ({ id, name: ['Dual-class / super-voting', 'Staggered board', 'Supermajority requirements', 'Poison pill', 'Special meeting rights', 'Written consent'][i] ?? id, area: 'Control', thresholds: {}, severity: 'medium' })),
  { id: 'auditor_tenure', name: 'Auditor tenure', area: 'Audit', thresholds: { years: 20 }, severity: 'medium' },
  { id: 'non_audit_fees', name: 'Non-audit fees', area: 'Audit', thresholds: { maximum_pct: 50 }, severity: 'medium' },
  { id: 'say_on_pay', name: 'Say-on-pay support', area: 'Outcomes & board effectiveness', thresholds: { medium_below_pct: 80, high_below_pct: 70 }, severity: 'medium' },
  { id: 'tsr', name: 'TSR lag versus peers', area: 'Outcomes & board effectiveness', thresholds: { medium_lag_points: 0, high_lag_points: 25 }, severity: 'medium' },
  { id: 'activist', name: 'Activist campaign / settlement', area: 'Outcomes & board effectiveness', thresholds: {}, severity: 'medium' },
  { id: 'succession', name: 'Succession disclosure', area: 'Key person', thresholds: {}, severity: 'medium' },
  { id: 'key_person', name: 'Key-person dependency', area: 'Key person', thresholds: {}, severity: 'high' },
  { id: 'pay_design', name: 'Pay design (qualitative)', area: 'Pay', thresholds: {}, severity: 'high' },
  { id: 'related_party', name: 'Related-party judgement (qualitative)', area: 'Conflicts', thresholds: {}, severity: 'high' },
  { id: 'responsiveness', name: 'Board responsiveness (qualitative)', area: 'Responsiveness', thresholds: {}, severity: 'medium' },
  { id: 'risk_committee', name: 'Dedicated board risk committee', area: RISK_CATEGORY, thresholds: {}, severity: 'high' },
  { id: 'risk_chair_independent', name: 'Independent risk committee chair', area: RISK_CATEGORY, thresholds: {}, severity: 'medium' },
  { id: 'risk_expert', name: 'Named risk expert on the board (strength only)', area: RISK_CATEGORY, thresholds: {}, severity: 'low' },
  { id: 'cro_access', name: 'Chief Risk Officer access to the board', area: RISK_CATEGORY, thresholds: {}, severity: 'medium' },
  { id: 'risk_adjusted_pay', name: 'Risk-adjusted incentive pay', area: RISK_CATEGORY, thresholds: {}, severity: 'medium' },
  { id: 'regulatory_enforcement', name: 'Regulatory enforcement action', area: RISK_CATEGORY, thresholds: {}, severity: 'high' },
  { id: 'safety_committee', name: 'Board safety & operations committee', area: SAFETY_CATEGORY, thresholds: {}, severity: 'medium' },
  { id: 'safety_in_pay', name: 'Safety or quality in incentive pay', area: SAFETY_CATEGORY, thresholds: {}, severity: 'low' },
  { id: 'safety_event', name: 'Major safety or environmental event', area: SAFETY_CATEGORY, thresholds: {}, severity: 'high' },
] as const;
export const riskSeverity = z.enum(['high', 'medium', 'low']);
function defaultRules() { return Object.fromEntries(RULES.map(r => [r.id, { enabled: true, thresholds: { ...r.thresholds } as Record<string, number>, severity: riskSeverity.parse(r.severity), preserve_ai_severity: true }])); }
export const policySchema = z.object({
  version: z.literal(1), id: z.string().min(1).max(100), name: z.string().trim().min(1).max(80), founder_friendly_when_outperforming: z.boolean(), sector_profiles: z.boolean().default(true),
  // Older saved/shared policies lack newer rules; fill missing ones from defaults before validating.
  rules: z.preprocess(r => r && typeof r === 'object' && !Array.isArray(r) ? { ...defaultRules(), ...r } : r, z.record(z.string(), z.object({ enabled: z.boolean(), thresholds: z.record(z.string(), z.number().finite().min(0).max(10000)), severity: riskSeverity, preserve_ai_severity: z.boolean() }))),
  // Older saved/shared policies predate the sector areas: fill them with 0 so they stay valid.
  weights: z.preprocess(w => w && typeof w === 'object' && !Array.isArray(w) ? { [RISK_CATEGORY]: 0, [SAFETY_CATEGORY]: 0, ...w } : w, z.record(z.string(), z.number().min(0).max(100))), grades: z.object({ A: z.number().min(0).max(100), B: z.number().min(0).max(100), C: z.number().min(0).max(100), D: z.number().min(0).max(100) }),
  votes: z.object({ director: z.array(z.string()), board: z.array(z.string()), pay: z.array(z.string()), auditor: z.array(z.string()), pay_minimum_severity: riskSeverity }),
}).superRefine((p, ctx) => {
  if (CATEGORIES.some(c => !(c in p.weights)) || Object.keys(p.weights).some(c => !CATEGORIES.some(k => k === c)) || Math.abs(Object.values(p.weights).reduce((a,b)=>a+b,0) - 100) > 0.001) ctx.addIssue({ code: 'custom', message: 'Area weights must sum to 100%.' });
  if (!(p.grades.A > p.grades.B && p.grades.B > p.grades.C && p.grades.C > p.grades.D)) ctx.addIssue({ code: 'custom', message: 'Grade bands must descend: A > B > C > D.' });
  for (const def of RULES) {
    const rule = p.rules[def.id];
    if (!rule || Object.keys(def.thresholds).some(k => !(k in rule.thresholds))) ctx.addIssue({ code: 'custom', message: `Missing rule or threshold: ${def.name}` });
    if (rule && Object.keys(rule.thresholds).some(k => /pct/.test(k) && (rule.thresholds[k] ?? 0) > 100)) ctx.addIssue({ code: 'custom', message: 'Percentage thresholds must be between 0 and 100.' });
  }
  const pay = p.rules['say_on_pay']?.thresholds;
  if (pay && (pay['high_below_pct'] ?? 0) > (pay['medium_below_pct'] ?? 0)) ctx.addIssue({ code: 'custom', message: 'High say-on-pay threshold must not exceed medium.' });
  const tsr = p.rules['tsr']?.thresholds;
  if (tsr && (tsr['high_lag_points'] ?? 0) < (tsr['medium_lag_points'] ?? 0)) ctx.addIssue({ code: 'custom', message: 'High TSR lag must not be below medium.' });
  for (const ids of [p.votes.director, p.votes.board, p.votes.pay, p.votes.auditor]) if (ids.some(id => !RULES.some(r => r.id === id))) ctx.addIssue({ code: 'custom', message: 'Unknown vote rule.' });
});
export type HousePolicy = z.infer<typeof policySchema>;
export const DEFAULT_POLICY: HousePolicy = {
  version: 1, id: 'default', name: 'ProxyLens default', founder_friendly_when_outperforming: false, sector_profiles: true,
  rules: defaultRules(),
  weights: { ...WEIGHTS }, grades: { A: 90, B: 80, C: 70, D: 60 },
  votes: { director: ['tenure','overboarding','attendance'], board: ['independence','chair','founder_control','dual_class','staggered','supermajority','poison_pill','special_meeting','written_consent','succession','key_person','activist','tsr','responsiveness','risk_committee','risk_chair_independent','regulatory_enforcement','safety_committee','safety_event'], pay: ['pay_design','say_on_pay','tsr','risk_adjusted_pay'], auditor: ['auditor_tenure','non_audit_fees'], pay_minimum_severity: 'medium' },
};
const owner: HousePolicy = structuredClone(DEFAULT_POLICY);
owner.id = 'owner'; owner.name = 'Long-term owner / founder-friendly'; owner.founder_friendly_when_outperforming = true;
owner.weights['Key person'] = 25; owner.weights['Control'] = 10; owner.weights['Pay'] = 10;
const strict: HousePolicy = structuredClone(DEFAULT_POLICY);
strict.id = 'strict'; strict.name = 'Strict stewardship';
if (strict.rules['chair']) strict.rules['chair'].thresholds['independent_chair_required'] = 1;
if (strict.rules['tenure']) { strict.rules['tenure'].thresholds['years'] = 9; strict.rules['tenure'].thresholds['independent_only'] = 0; }
if (strict.rules['overboarding']) strict.rules['overboarding'].thresholds['non_exec_total_boards'] = 3;
if (strict.rules['say_on_pay']) strict.rules['say_on_pay'].thresholds['medium_below_pct'] = 90;
export const PRESETS = [DEFAULT_POLICY, owner, strict];
export function parsePolicy(text: string) { if (text.length > 64000) throw new Error('Policy file is too large.'); return policySchema.parse(JSON.parse(text)); }
export function encodePolicy(p: HousePolicy) { return btoa(unescape(encodeURIComponent(JSON.stringify(policySchema.parse(p))))); }
export function decodePolicy(text: string) { if (text.length > 90000) throw new Error('Share link is too large.'); return parsePolicy(decodeURIComponent(escape(atob(text)))); }
