import type { Flag, Proposal, Report, Severity } from '../report-types';
import { CATEGORIES, pyRound, PENALTY_POINTS, STRUCTURAL_PENALTIES as SP, RISK_CATEGORY, SAFETY_CATEGORY } from '../engine/scoring';
import { asSector, effectiveWeights, type Sector } from '../engine/sector';
import { DEFAULT_POLICY, RULES, type HousePolicy } from './policy';
import { verifiedValue as value, type EvidenceFact, factsCompatible, withV3Defaults } from './facts';
import { applyCoverage, assessedPublicAreas } from '../coverage';
export type PolicyFlag = Flag & { rule_id: string; director_name?: string; penalty?: number };
export type PolicyProposal = Proposal & { triggered_rules: string[]; director_votes: { name: string; guidance: 'For' | 'Against'; triggered_rules: string[] }[] };
export type PolicyReport = Omit<Report, "flags" | "proposals"> & { flags: PolicyFlag[]; proposals: PolicyProposal[]; scored_with: string; policy_changes: string[]; facts_ready: boolean; score: Report['score'] & { sector: Sector; sector_profile_applied: boolean } };
const severityRank: Record<string, number> = { positive: 0, low: 1, medium: 2, high: 3 };
export function qualitativeRule(flag: Flag) {
  // Only qualitative categories remain AI judgements. Structural rules are derived exclusively from facts.
  if (flag.category === 'Pay') return 'pay_design';
  if (flag.category === 'Conflicts') return 'related_party';
  if (flag.category === 'Responsiveness') return 'responsiveness';
  return null;
}
/** Ordinary-course insider lending on market terms (Regulation O) is routine banking, not a conflict. */
export function isRoutineBankLending(quote: string) {
  return /ordinary course/i.test(quote) && /substantially the same terms|Regulation O|prevailing at the time for comparable/i.test(quote);
}
export function policyWeights(policy: HousePolicy, sector: Sector) {
  return policy.sector_profiles !== false ? effectiveWeights(policy.weights, sector) : { ...policy.weights };
}
export function evaluateReport(report: Report, policy: HousePolicy): PolicyReport {
  const sector = asSector(report.meta.sector);
  const sector_profile_applied = policy.sector_profiles !== false;
  const weights = policyWeights(policy, sector);
  const facts = report.facts && factsCompatible(report.facts_meta) ? withV3Defaults(report.facts) : undefined;
  if (!facts) {
    const covered = applyCoverage(report.score.by_category, weights, assessedPublicAreas(report, undefined, report.flags));
    const overall = pyRound(covered.raw);
    const grade = !covered.coverage.assessed ? '—' : overall >= policy.grades.A ? 'A' : overall >= policy.grades.B ? 'B' : overall >= policy.grades.C ? 'C' : overall >= policy.grades.D ? 'D' : 'E';
    return { ...report, score: { ...report.score, overall, grade, weights, by_category: covered.by_category, coverage: covered.coverage, sector, sector_profile_applied }, flags: report.flags.map(f => ({ ...f, rule_id: '' })), proposals: report.proposals.map(p => ({ ...p, triggered_rules: [], director_votes: [] })), scored_with: 'ProxyLens default (facts pending)', policy_changes: [], facts_ready: false };
  }
  const flags: PolicyFlag[] = [];
  const tsr = value(facts.tsr);
  const outperforming = tsr !== null && tsr.company_tsr > tsr.peer_group_tsr;
  const enabled = (id: string) => policy.rules[id]?.enabled === true && !(policy.founder_friendly_when_outperforming && outperforming && ['founder_control','dual_class','chair'].includes(id));
  const threshold = (id: string, key: string) => policy.rules[id]?.thresholds[key] ?? 0;
  const add = (id: string, e: EvidenceFact, title: string, explanation: string, base?: Severity, director?: string, penalty?: number) => {
    if (!enabled(id) || !e.verified || e.value === null) return;
    const def = RULES.find(r => r.id === id), rule = policy.rules[id];
    if (!def || !rule || (weights[def.area] ?? 0) <= 0) return;
    const severity = base === 'positive' ? base : rule.preserve_ai_severity && base ? base : rule.severity;
    flags.push({ rule_id: id, category: def.area, severity, title, explanation, policy_rule: def.name, evidence_quote: e.evidence_quote, page: e.page, verified: true, ...(director ? { director_name: director } : {}), ...(penalty !== undefined && rule.preserve_ai_severity ? { penalty } : {}) });
  };
  const directors = facts.directors;
  const knownIndependent = directors.every(d => value(d.independent) !== null);
  const independent = directors.filter(d => value(d.independent) === true).length;
  const pct = directors.length ? pyRound(100 * independent / directors.length) : 0;
  const independenceEvidence = directors.find(d => d.independent.verified)?.independent;
  if (directors.length && knownIndependent && pct < threshold('independence','minimum_pct') && independenceEvidence) add('independence', independenceEvidence, 'Board independence below policy minimum', `${independent} of ${directors.length} directors are independent (${pct}%). Policy minimum: ${threshold('independence','minimum_pct')}%.`, pct < threshold('independence','high_below_pct') ? 'high' : 'medium', undefined, pct < threshold('independence','high_below_pct') ? SP.independence.high : SP.independence.medium);
  const combined = value(facts.ceo_is_chair) === true;
  const independentChairRequired = threshold('chair','independent_chair_required') === 1;
  const chairDirector = directors.find(d => /chair/i.test(value(d.role) ?? ''));
  if ((combined && (independentChairRequired || value(facts.lead_independent_director) === false)) || (independentChairRequired && chairDirector && value(chairDirector.independent) === false)) add('chair', combined ? facts.ceo_is_chair : chairDirector?.independent ?? facts.ceo_is_chair, 'Chair structure does not meet policy', independentChairRequired ? 'An independent chair is required by this policy.' : 'CEO and chair roles are combined without a verified lead independent director.', 'medium', undefined, combined && value(facts.lead_independent_director) === false ? SP.chair.no_lead_director : SP.chair.other);
  for (const d of directors) {
    const tenure = value(d.tenure_years), boards = value(d.other_public_boards), attendance = value(d.attendance_pct);
    if ((threshold('tenure','independent_only') === 0 || value(d.independent) === true) && tenure !== null && tenure > threshold('tenure','years')) add('tenure', d.tenure_years, `${d.name}: director tenure`, `${tenure} years exceeds the ${threshold('tenure','years')}-year limit.`, 'medium', d.name);
    const isCeo = /\bchief executive\b|\bCEO\b/i.test(value(d.role) ?? '');
    const maximum = threshold('overboarding', isCeo ? 'ceo_total_boards' : 'non_exec_total_boards');
    if (boards !== null && boards + 1 > maximum) add('overboarding', d.other_public_boards, `${d.name}: overboarding`, `${boards + 1} public boards in total exceeds the ${maximum}-board limit.`, 'medium', d.name);
    if (attendance !== null && attendance < threshold('attendance','minimum_pct')) add('attendance', d.attendance_pct, `${d.name}: meeting attendance`, `${attendance}% is below the ${threshold('attendance','minimum_pct')}% minimum.`, 'high', d.name);
    else if (attendance === null && threshold('attendance','minimum_pct') === 75 && value(d.attendance_below_75) === true) add('attendance', d.attendance_below_75, `${d.name}: meeting attendance`, 'Attendance below 75% is disclosed.', 'high', d.name);
  }
  const founderControl = value(facts.founder_voting_control_pct);
  if (founderControl !== null && founderControl >= threshold('founder_control','maximum_pct')) add('founder_control',facts.founder_voting_control_pct,'Founder voting control',`${founderControl}% voting power meets the ${threshold('founder_control','maximum_pct')}% control threshold.`, 'medium');
  const control: [string, EvidenceFact<boolean>, boolean][] = [['dual_class',facts.dual_class_or_super_voting,true],['staggered',facts.staggered_board,true],['supermajority',facts.supermajority_requirements,true],['poison_pill',facts.poison_pill,true],['special_meeting',facts.shareholders_can_call_special_meeting,false],['written_consent',facts.written_consent,false]];
  for (const [id,e,trigger] of control) if (value(e) === trigger) { const name = RULES.find(r=>r.id===id)?.name ?? id; add(id,e,name,`${name} triggers the active policy.`, 'medium'); }
  const auditTenure = value(facts.auditor_tenure_years), fees = value(facts.non_audit_fee_pct_of_audit_fee);
  if (auditTenure !== null && auditTenure > threshold('auditor_tenure','years')) add('auditor_tenure',facts.auditor_tenure_years,'Long auditor tenure',`${auditTenure} years exceeds the ${threshold('auditor_tenure','years')}-year limit.`, 'medium');
  if (fees !== null && fees > threshold('non_audit_fees','maximum_pct')) add('non_audit_fees',facts.non_audit_fee_pct_of_audit_fee,'Non-audit fee ratio',`${fees}% exceeds the ${threshold('non_audit_fees','maximum_pct')}% limit.`, 'medium');
  const support = value(facts.say_on_pay_support_pct);
  if (support !== null && support < threshold('say_on_pay','medium_below_pct')) add('say_on_pay',facts.say_on_pay_support_pct,'Say-on-pay opposition',`Last disclosed support: ${support}%.`,support < threshold('say_on_pay','high_below_pct') ? 'high' : 'medium');
  if (tsr) { const lag = tsr.peer_group_tsr - tsr.company_tsr; if (lag >= threshold('tsr','medium_lag_points') || lag < 0) add('tsr',facts.tsr,lag < 0 ? 'TSR exceeds peer group' : 'TSR trails peer group',`Over ${tsr.period_years} years ending ${tsr.end_year}, $100 returned $${tsr.company_tsr} at the company versus $${tsr.peer_group_tsr} for ${tsr.peer_group}.`,lag < 0 ? 'positive' : lag > threshold('tsr','high_lag_points') ? 'high' : 'medium'); }
  if (value(facts.activist_campaign_or_settlement) === true) add('activist',facts.activist_campaign_or_settlement,'Disclosed activist involvement','An activist campaign or settlement is disclosed.', 'medium');
  const dependency = value(facts.key_person_dependency);
  if (dependency && dependency !== 'low') {
    add('key_person',facts.key_person_dependency,'Key-person dependency',`${dependency} dependency is disclosed.`,dependency,undefined,dependency === 'high' ? SP.key_person.high : SP.key_person.medium);
    if (value(facts.succession_plan_disclosed) === false) add('succession',facts.succession_plan_disclosed,'Succession plan not disclosed','No succession plan is disclosed for the identified key-person dependency.', 'medium',undefined,SP.succession);
  }
  // Sector rules: only verified facts count; silence is neither a strength nor a penalty.
  const committees = value(facts.board_committees), metrics = value(facts.incentive_metrics);
  const riskCommittee = committees?.some(c => /risk/i.test(c)) ?? false;
  if (committees && committees.length && !riskCommittee) add('risk_committee', facts.board_committees, 'No dedicated board risk committee', `Standing committees: ${committees.join(', ')}.`, 'high');
  if (riskCommittee) for (const d of directors) if ((value(d.committee_chair_roles) ?? []).some(c => /risk/i.test(c)) && value(d.independent) === false) add('risk_chair_independent', d.independent, `${d.name}: risk committee chair is not independent`, 'The risk committee is chaired by a non-independent director.', 'medium', d.name);
  if (value(facts.risk_expert_named) === true) add('risk_expert', facts.risk_expert_named, 'Director with risk-management expertise', 'The filing identifies a director with risk-management expertise.', 'positive');
  const cro = value(facts.cro_reports_to_board);
  if (cro !== null) add('cro_access', facts.cro_reports_to_board, cro ? 'Chief Risk Officer reports to the board' : 'Chief Risk Officer lacks direct board access', cro ? 'The Chief Risk Officer reports to or meets regularly with the board or risk committee.' : 'The filing states the Chief Risk Officer does not report to the board or risk committee.', cro ? 'positive' : 'medium');
  if (value(facts.incentive_risk_adjustment) === true) add('risk_adjusted_pay', facts.incentive_risk_adjustment, 'Incentives include risk adjustment', 'Incentive pay includes explicit risk adjustment, deferral or conduct-related clawback.', 'positive');
  else if (metrics && metrics.some(m => /ROE|ROTCE|return on|EPS|earnings|net income/i.test(m)) && !metrics.some(m => /risk|capital|CET1|credit quality|compliance|control/i.test(m))) add('risk_adjusted_pay', facts.incentive_metrics, 'Incentives reward returns without risk adjustment', `Incentive metrics: ${metrics.join(', ')}.`, 'medium');
  if (value(facts.regulatory_enforcement_action) === true) add('regulatory_enforcement', facts.regulatory_enforcement_action, 'Regulatory enforcement action disclosed', 'The filing discloses a current regulatory enforcement action, consent order or formal agreement.', 'high');
  if (committees && committees.length) { const safe = committees.some(c => /safety|environment|health|EHS|operations|sustainability/i.test(c)); add('safety_committee', facts.board_committees, safe ? 'Board committee oversees safety and operations' : 'No board committee oversees safety and operations', `Standing committees: ${committees.join(', ')}.`, safe ? 'positive' : 'medium'); }
  if (metrics) { const safe = metrics.some(m => /safety|TRIR|injur|quality|recall|environment|emission/i.test(m)); add('safety_in_pay', facts.incentive_metrics, safe ? 'Safety or quality is in incentive pay' : 'No safety or quality metric in incentive pay', `Incentive metrics: ${metrics.join(', ')}.`, safe ? 'positive' : 'low'); }
  if (value(facts.major_safety_or_environmental_event) === true) add('safety_event', facts.major_safety_or_environmental_event, 'Major safety or environmental event disclosed', 'The filing discloses a fatality, major recall, safety investigation or significant environmental penalty in the last 3 years.', 'high');
  for (const f of report.flags) {
    if (sector === 'financials' && f.category === 'Conflicts' && isRoutineBankLending(f.evidence_quote)) continue;
    const id = qualitativeRule(f), rule = id ? policy.rules[id] : null;
    if (id && rule?.enabled) flags.push({ ...f, rule_id: id, severity: f.severity === 'positive' || rule.preserve_ai_severity ? f.severity : rule.severity });
  }
  const scored = CATEGORIES.filter(c => (weights[c] ?? 0) > 0);
  const by: Record<string, number> = Object.fromEntries(scored.map(c=>[c,100]));
  const strengths = new Set<string>();
  for (const f of flags) {
    if (f.severity === 'positive') { if (f.verified) strengths.add(f.category); continue; }
    if (!(f.category in by)) continue;
    const penalty = f.penalty ?? PENALTY_POINTS[f.severity];
    by[f.category] = (by[f.category] ?? 100) - (f.verified ? penalty : Math.floor(penalty/2));
  }
  for (const c of scored) by[c] = Math.max(0,Math.min(100,(by[c] ?? 100)+(strengths.has(c)?6:0)));
  const covered = applyCoverage(by, weights, assessedPublicAreas(report, facts, flags));
  const overall = pyRound(covered.raw);
  const grade = !covered.coverage.assessed ? '—' : overall >= policy.grades.A ? 'A' : overall >= policy.grades.B ? 'B' : overall >= policy.grades.C ? 'C' : overall >= policy.grades.D ? 'D' : 'E';
  const risk = flags.filter(f=>f.severity !== 'positive');
  const namedVotes = directors.map(d=>{
    const isGovernanceChair = (value(d.committee_chair_roles) ?? []).some(c=>/governance|nominat/i.test(c));
    const triggered = risk.filter(f => (f.director_name === d.name && policy.votes.director.includes(f.rule_id)) || (!f.director_name && isGovernanceChair && policy.votes.board.includes(f.rule_id)));
    return { name: d.name, guidance: triggered.length ? 'Against' as const : 'For' as const, triggered_rules: [...new Set(triggered.map(f=>f.policy_rule))] };
  });
  const proposals: PolicyProposal[] = report.proposals.map(p=>{
    const resolution = facts.resolutions.find(b=>b.number===p.number && b.verified);
    // Missing or unverified ballot identity keeps original guidance; never guess a nominee from a title.
    if (!resolution) return { ...p, triggered_rules:['Ballot identity not verified; original AI guidance retained'], director_votes:[] };
    const votes = resolution.type==='director' ? namedVotes.filter(v=>resolution.director_names.includes(v.name)) : [];
    const relevant = risk.filter(f=>resolution.type==='pay' ? policy.votes.pay.includes(f.rule_id) && (severityRank[f.severity]??0)>=(severityRank[policy.votes.pay_minimum_severity]??0) : resolution.type==='auditor' ? policy.votes.auditor.includes(f.rule_id) : false);
    const triggered = [...new Set([...votes.flatMap(v=>v.triggered_rules),...relevant.map(f=>f.policy_rule)])];
    return { ...p, guidance: triggered.length ? 'Against' : 'For', triggered_rules:triggered, director_votes:votes };
  });
  const changes: string[] = [];
  if (policy !== DEFAULT_POLICY) {
    const baseline = evaluateReport(report, DEFAULT_POLICY);
    for (const def of RULES) {
      const signature = (items: PolicyFlag[]) => JSON.stringify(items.filter(f=>f.rule_id===def.id).map(f=>({severity:f.severity,penalty:f.penalty,director:f.director_name})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
      if (signature(baseline.flags)!==signature(flags)) changes.push(`${def.name}: ${!enabled(def.id) ? 'off' : 'threshold / severity changed'}`);
    }
    if (CATEGORIES.some(c=>(policy.weights[c]??0)!==(DEFAULT_POLICY.weights[c]??0))) changes.push('Area weights modified');
    if (!sector_profile_applied && sector !== 'default') changes.push('Sector profile off');
    if (JSON.stringify(policy.grades)!==JSON.stringify(DEFAULT_POLICY.grades)) changes.push('Grade bands modified');
  }
  return { ...report, flags:flags.sort((a,b)=>(severityRank[b.severity]??0)-(severityRank[a.severity]??0)), proposals, score:{ ...report.score, overall, grade, weights, sector, sector_profile_applied, by_category:covered.by_category, coverage:covered.coverage, board_independence_pct: knownIndependent ? pct : report.score.board_independence_pct, directors_total:directors.length, directors_independent:knownIndependent ? independent : report.score.directors_independent }, scored_with:policy.name, policy_changes:changes, facts_ready:true };
}
