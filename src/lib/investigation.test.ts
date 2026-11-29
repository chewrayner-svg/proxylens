import { describe, expect, it } from 'vitest';
import { canDigDeeper, canStartInvestigation, flagSeed, INVESTIGATION_LIMITS, mergeInvestigationNetwork, newLeads, whatThisMeans } from './investigation';
import type { Flag } from './report-types';
import type { Finding, Result } from './agent/agent/types';
import type { Network } from './network/types';
import { runAgent } from './agent/agent/runAgent';
import type { Edgar } from './agent/edgar';
import type { Llm } from './agent/agent/llm/types';
const flag: Flag = { category: 'Conflicts', severity: 'high', title: 'Related-party transaction', explanation: 'A director has an interest in the counterparty.', policy_rule: 'Related-party transactions', evidence_quote: 'original quote must not be copied', page: 1, verified: true };
const finding: Finding = { id: 'f1', seedId: 's1', docId: 'doc', quote: 'A verified quote.', claim: 'The filing discloses a related-party transaction.', title: 'Related-party transaction', severity: 'high', verified: true, source: { company: 'Tesla, Inc.', form: 'DEF 14A', filedAt: '2026-10-19', page: 5, url: 'https://www.sec.gov/Archives/edgar/data/1318605/file.htm' } };
const result: Result = { ticker: 'TSLA', startedAt: '', provider: 'test', seeds: [{ id: 's1', flag: 'test' }], outcomes: [], steps: [], findings: [finding], edges: [{ findingId: 'f1', from: 'Tesla, Inc.', to: 'xAI Holdings', type: 'related_party' }], summary: 'Unverified model summary not used', usage: { seconds: 1, toolCalls: 8, findingAttempts: 1 } };
const base: Network = { people: [], orgs: [{ id: 'tesla', name: 'Tesla Inc', normalised_name: 'tesla', ticker: 'TSLA' }], edges: [], votes: [], builds: [] };
describe('single-flag investigations', () => {
  it('uses exactly eight research calls even if the model requests ten', async () => {
    let lookups = 0, turns = 0;
    const edgar = { lookupCompany: async () => { lookups++; return { cik: '1318605', name: 'Tesla' }; } } as unknown as Edgar;
    const llm: Llm = { name: 'test', next: async () => { turns++; return turns === 1 ? { toolCalls: Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: 'lookupCompany', input: { ticker: 'TSLA', seedId: 's1' } })) } : { toolCalls: [{ id: 'finish', name: 'finish', input: { summary: 'Finished.', outcomes: [] } }] }; } };
    const run = await runAgent({ ticker: 'TSLA', seeds: [flagSeed(flag)], budget: { toolCalls: INVESTIGATION_LIMITS.calls, seconds: 10 }, edgar, llm });
    expect(run.usage.toolCalls).toBe(8);
    expect(lookups).toBe(9); // Initial issuer resolution plus eight budgeted research tools.
    expect(run.seeds).toHaveLength(1);
  });
  it('allows depth two and rejects depth three', () => {
    expect(canStartInvestigation(2, 1)).toBe(true);
    expect(canStartInvestigation(3, 1)).toBe(false);
  });
  it('allows the fifth agent, but never the sixth', () => {
    expect(canStartInvestigation(1, 4)).toBe(true);
    expect(canStartInvestigation(1, 5)).toBe(false);
  });
  it('only enables related-party, interlock and family-employment risk flags', () => {
    expect(canDigDeeper(flag)).toBe(true);
    expect(canDigDeeper({ ...flag, severity: 'medium' })).toBe(true);
    expect(canDigDeeper({ ...flag, severity: 'positive' })).toBe(false);
    expect(canDigDeeper({ ...flag, severity: 'low' })).toBe(false);
    expect(canDigDeeper({ ...flag, category: 'Board', title: 'Interlock', explanation: '', policy_rule: '' })).toBe(true);
    expect(canDigDeeper({ ...flag, category: 'Conflicts', title: 'Family employment', explanation: '', policy_rule: '' })).toBe(true);
    expect(canDigDeeper({ ...flag, category: 'Pay', title: 'Mega grant', explanation: '', policy_rule: '' })).toBe(false);
  });
  it('does not send original evidence as seed text for the agent to copy', () => {
    expect(flagSeed(flag).flag).not.toContain(flag.evidence_quote);
    expect(flagSeed(flag).id).toBe('s1');
  });
  it('adds verified edges with exact normalised IDs without mutating the base map', () => {
    const added = mergeInvestigationNetwork(base, [{ id: 'run', ticker: 'TSLA', result }]);
    expect(added.network.edges[0]?.source_id).toBe('tesla');
    expect(added.network.orgs).toHaveLength(2);
    expect(added.network.edges[0]).toMatchObject({ verified: true, current: false, edge_type: 'related_party_with', evidence_quote: finding.quote });
    expect(added.addedNodeIds).toEqual(['research:org:xai holdings']);
    expect(base.orgs).toHaveLength(1);
    expect(base.edges).toHaveLength(0);
  });
  it('never adds unverified evidence to the map or next-order leads', () => {
    const unverified = { ...result, findings: [{ ...finding, verified: false as unknown as true }] };
    expect(mergeInvestigationNetwork(base, [{ id: 'run', ticker: 'TSLA', result: unverified }]).network.edges).toHaveLength(0);
    expect(newLeads(unverified)).toEqual([]);
  });
  it('deduplicates cached map overlays', () => {
    const run = { id: 'run', ticker: 'TSLA', result };
    expect(mergeInvestigationNetwork(base, [run, run]).network.edges).toHaveLength(1);
  });
  it('uses only verified finding claims for the explanation', () => {
    expect(whatThisMeans(result)).toBe(finding.claim);
    expect(whatThisMeans({ ...result, findings: [] })).not.toContain(result.summary);
  });
});