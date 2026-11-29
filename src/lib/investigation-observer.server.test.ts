import { expect, it } from 'vitest';
import { observeInvestigation } from './investigation-observer.server';
import type { Edgar } from './agent/edgar';
import type { Llm } from './agent/agent/llm/types';
import type { InvestigationMessage } from './investigation';

it('streams a finding only after the agent accepts its verified quote', async () => {
  const events: InvestigationMessage[] = [];
  const llm: Llm = { name: 'test', next: async () => ({ toolCalls: [{ id: 'c1', name: 'recordFinding', input: { seedId: 's1', docId: 'doc', quote: 'Verified quote', title: 'Relationship', claim: 'Claim.', severity: 'high', edge: { from: 'Tesla', to: 'xAI', type: 'investment' } } }] }) };
  const edgar = { lookupCompany: async () => ({ cik: '1318605', name: 'Tesla' }), listFilings: async () => [{ url: 'https://www.sec.gov/Archives/edgar/data/1318605/proxy.htm', form: 'DEF 14A', filedAt: '2026-10-19', accession: '1' }], fetchDocument: async () => ({ docId: 'doc', url: 'https://www.sec.gov/Archives/edgar/data/1318605/proxy.htm', pages: 10, chunks: [] }), verifyQuote: async () => ({ ok: true, page: 7 }) } as unknown as Edgar;
  const observed = observeInvestigation(llm, edgar, event => events.push(event));
  await observed.edgar.lookupCompany('TSLA');
  await observed.edgar.listFilings('1318605');
  await observed.edgar.fetchDocument('https://www.sec.gov/Archives/edgar/data/1318605/proxy.htm');
  await observed.llm.next({ system: 'test', messages: [], tools: [] });
  observed.onStep({ t: 1, type: 'tool_call', tool: 'recordFinding', summary: 'Checking' });
  expect(events.filter(event => event.kind === 'finding')).toHaveLength(0);
  await observed.edgar.verifyQuote('doc', 'Verified quote');
  observed.onStep({ t: 2, type: 'finding', tool: 'recordFinding', summary: 'Accepted' });
  const accepted = events.find(event => event.kind === 'finding');
  expect(accepted?.kind === 'finding' ? accepted.finding.source : null).toMatchObject({ page: 7, company: 'Tesla', form: 'DEF 14A', filedAt: '2026-10-19' });
  expect(accepted?.kind === 'finding' ? accepted.edge?.to : null).toBe('xAI');
});