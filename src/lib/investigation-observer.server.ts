import type { Edgar } from './agent/edgar';
import type { Llm, ToolCall } from './agent/agent/llm/types';
import type { Edge, Finding, StepEvent } from './agent/agent/types';
import type { InvestigationMessage } from './investigation';

/** Observe accepted recordFinding events without modifying the ported agent. */
export function observeInvestigation(llm: Llm, edgar: Edgar, emit: (message: InvestigationMessage) => void) {
  const companies = new Map<string, string>();
  const metadata = new Map<string, { company: string; form: string; filedAt: string; url: string }>();
  const documents = new Map<string, { company: string; form: string; filedAt: string; url: string }>();
  const calls: ToolCall[] = [];
  let active: ToolCall | undefined;
  let verification: { ok: boolean; page?: number } = { ok: false };
  let companyName = '';
  const findings: Finding[] = [], edges: Edge[] = [];
  const client: Edgar = {
    ...edgar,
    lookupCompany: async ticker => { const result = await edgar.lookupCompany(ticker); companyName ||= result.name; companies.set(result.cik.replace(/^0+/, ''), result.name); return result; },
    listFilings: async (cik, forms, limit) => {
      const rows = await edgar.listFilings(cik, forms, limit);
      for (const row of rows) metadata.set(row.url, { ...row, company: companies.get(cik.replace(/^0+/, '')) ?? companyName });
      return rows;
    },
    fullTextSearch: async (query, options) => {
      const rows = await edgar.fullTextSearch(query, options);
      for (const row of rows) metadata.set(row.url, row);
      return rows;
    },
    fetchDocument: async url => {
      const document = await edgar.fetchDocument(url);
      documents.set(document.docId, metadata.get(url) ?? { company: companyName, form: 'unknown', filedAt: 'unknown', url });
      return document;
    },
    verifyQuote: async (docId, quote) => { const result = await edgar.verifyQuote(docId, quote); verification = result; return result; },
  };
  const model: Llm = {
    get name() { return llm.name; },
    next: async request => { const response = await llm.next(request); calls.push(...response.toolCalls.filter(c => c.name === 'recordFinding')); return response; },
  };
  return { llm: model, edgar: client, findings, edges,
    onStep: (event: StepEvent) => {
      emit({ kind: 'step', event });
      if (event.type === 'tool_call' && event.tool === 'recordFinding') { active = calls.shift(); verification = { ok: false }; }
      if (event.type !== 'finding' || !active || !verification.ok) return;
      const input = active.input;
      const source = documents.get(String(input['docId'] ?? ''));
      const severity = input['severity'];
      if (!source || !['high', 'medium', 'low'].includes(String(severity))) return;
      const finding: Finding = { id: `f${findings.length + 1}`, seedId: String(input['seedId']), docId: String(input['docId']),
        quote: String(input['quote']), claim: String(input['claim']), title: String(input['title']),
        severity: severity as Finding['severity'], verified: true, source: { ...source, page: verification.page ?? 1 } };
      findings.push(finding);
      let edge: Edge | null = null;
      const proposed = input['edge'] as { from?: unknown; to?: unknown; type?: unknown } | undefined;
      if (proposed && typeof proposed.from === 'string' && typeof proposed.to === 'string' && ['board_seat','related_party','family','investment'].includes(String(proposed.type))) {
        edge = { findingId: finding.id, from: proposed.from, to: proposed.to, type: proposed.type as Edge['type'] };
        edges.push(edge);
      }
      emit({ kind: 'finding', finding, edge });
      active = undefined;
    },
  };
}