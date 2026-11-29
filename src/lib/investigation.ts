import type { Flag } from './report-types';
import type { Edge, Finding, Result, Seed, StepEvent } from './agent/agent/types';
import type { Network } from './network/types';
import { normaliseOrg, normalisePerson } from './network/resolution';

export const INVESTIGATION_LIMITS = { calls: 8, depth: 2, agents: 5 } as const;
export type Investigation = {
  id: string; ticker: string; report_url: string; parent_id: string | null; depth: number;
  title: string; seed: Seed; status: 'running' | 'done' | 'error';
  result: Result | null; error: string | null;
};
export type InvestigationMessage =
  | { kind: 'started'; run: Investigation }
  | { kind: 'cached'; run: Investigation }
  | { kind: 'provider'; provider: string }
  | { kind: 'step'; event: StepEvent }
  | { kind: 'finding'; finding: Finding; edge: Edge | null }
  | { kind: 'result'; result: Result }
  | { kind: 'error'; message: string };
export function canDigDeeper(flag: Flag): boolean {
  return (flag.severity === 'high' || flag.severity === 'medium') && /related[- ](party|person)|interlock|other (public )?boards|overboarding|family.*(employ|business)|employ.*family/i.test(`${flag.category} ${flag.title} ${flag.explanation} ${flag.policy_rule}`);
}
export function canStartInvestigation(depth: number, total: number): boolean {
  return depth <= INVESTIGATION_LIMITS.depth && depth >= 1 && total < INVESTIGATION_LIMITS.agents;
}
export function flagSeed(flag: Flag): Seed {
  // No original quote in the seed: the agent must find evidence rather than copying seed text.
  return { id: 's1', flag: `${flag.title}. ${flag.explanation}`.slice(0, 1500) };
}
export function verifiedFindings(result: Pick<Result, 'findings'>): Finding[] {
  return result.findings.filter(f => f.verified === true && /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\//.test(f.source.url));
}
export function newLeads(result: Result): string[] {
  const verified = verifiedFindings(result);
  const ids = new Set(verified.map(f => f.id));
  return [...new Set(result.edges.filter(e => ids.has(e.findingId)).flatMap(e => [e.from, e.to]))].filter(Boolean);
}
export function whatThisMeans(result: Result): string {
  const claims = verifiedFindings(result).slice(0, 2).map(f => f.claim.trim()).filter(Boolean);
  return claims.length ? claims.join(' ') : 'No additional quote-verified evidence was found in this investigation.';
}
export const plainCopy = (text: string) => text.replace(/\u2014/g, '-');
export function mergeInvestigationNetwork(base: Network, runs: Pick<Investigation, 'id' | 'ticker' | 'result'>[]): { network: Network; addedNodeIds: string[] } {
  const network: Network = { ...base, people: [...base.people], orgs: [...base.orgs], edges: [...base.edges] };
  const addedNodeIds: string[] = [];
  for (const run of runs) {
    if (!run.result) continue;
    const findings = verifiedFindings(run.result);
    for (const edge of run.result.edges) {
      const finding = findings.find(f => f.id === edge.findingId);
      if (!finding) continue;
      const resolve = (name: string): { id: string; type: 'person' | 'org' } => {
        const personName = normalisePerson(name), orgName = normaliseOrg(name);
        const person = network.people.find(p => p.normalised_name === personName);
        if (person) return { id: person.id, type: 'person' };
        const org = network.orgs.find(o => o.normalised_name === orgName);
        if (org) return { id: org.id, type: 'org' };
        // Unknown entity kinds remain organisations; never infer a person from a name-shaped string.
        const id = `research:org:${orgName || name}`;
        network.orgs.push({ id, name, normalised_name: orgName, ticker: null });
        addedNodeIds.push(id);
        return { id, type: 'org' };
      };
      const from = resolve(edge.from), to = resolve(edge.to);
      const id = `research:${run.id}:${finding.id}:${edge.from}:${edge.to}`;
      if (network.edges.some(e => e.id === id)) continue;
      network.edges.push({ id, source_type: from.type, source_id: from.id, target_type: to.type, target_id: to.id,
        edge_type: edge.type === 'board_seat' ? 'affiliated_with' : edge.type === 'family' ? 'family_of' : 'related_party_with',
        label: finding.title, current: false, evidence_quote: finding.quote, page: finding.source.page,
        filing_url: finding.source.url, verified: true, company_ticker: run.ticker });
    }
  }
  return { network, addedNodeIds };
}