import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Database, Json } from '@/integrations/supabase/types';
import type { Report } from './report-types';
import type { Investigation } from './investigation';
import { canDigDeeper, flagSeed, newLeads } from './investigation';
import { evaluateReport } from './house-policy/evaluate';
import { DEFAULT_POLICY } from './house-policy/policy';
import bundledTsla from '@/data/TSLA.json';
import bundledNvda from '@/data/NVDA.json';

export type InvestigationInput = { ticker: string; title?: string; quote?: string; parentId?: string; lead?: string };
export async function prepareInvestigation(input: InvestigationInput, config: { url: string; key: string }) {
  const client = createClient<Database>(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers); if (config.key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${config.key}`) headers.delete('Authorization');
    headers.set('apikey', config.key); return fetch(input, { ...init, headers });
  } } });
  const { data, error } = await client.from('reports').select('report').eq('ticker', input.ticker).eq('status', 'done').maybeSingle();
  if (error) throw new Error('The company report could not be read.');
  const fallback = input.ticker === 'TSLA' ? bundledTsla : input.ticker === 'NVDA' ? bundledNvda : null;
  const report = (data?.report ?? fallback) as unknown as Report | null;
  if (!report || !/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\//.test(report.meta.url)) throw new Error('Dig deeper requires a public SEC report.');
  let title: string, seed: { id: string; flag: string };
  if (input.parentId) {
    const { data: parent } = await client.from('report_investigations').select('*').eq('id', input.parentId).eq('ticker', input.ticker).eq('report_url', report.meta.url).eq('status', 'done').maybeSingle();
    const run = parent as unknown as Investigation | null;
    if (!run?.result || !input.lead || !newLeads(run.result).includes(input.lead)) throw new Error('This lead was not found in verified evidence.');
    title = input.lead;
    const evidence = run.result.findings.filter(f => f.verified).map(f => f.title).join('; ');
    seed = { id: 's1', flag: `Investigate ${title}, identified in verified public filings concerning ${input.ticker}. Parent findings: ${evidence}. Find additional disclosed relationships and context.`.slice(0, 1500) };
  } else {
    // The browser can show the bundled fallback while public storage is unreachable.
    // Accept its canonical flags only when it refers to the identical SEC filing.
    const bundled = fallback as unknown as Report | null;
    const candidates = [...evaluateReport(report, DEFAULT_POLICY).flags, ...report.flags,
      ...(bundled?.meta.url === report.meta.url ? [...evaluateReport(bundled, DEFAULT_POLICY).flags, ...bundled.flags] : [])];
    const flag = candidates.find(f => f.title === input.title && f.evidence_quote === input.quote && canDigDeeper(f));
    if (!flag) throw new Error('This flag is not an eligible red flag in the saved report.');
    title = flag.title; seed = flagSeed(flag);
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([input.ticker, report.meta.url, input.parentId ?? null, title, seed.flag])));
  const id = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  const { data: claim, error: claimError } = await supabaseAdmin.rpc('claim_report_investigation', { p_id: id, p_ticker: input.ticker,
    p_report_url: report.meta.url, p_parent_id: input.parentId ?? null as unknown as string, p_title: title, p_seed: seed as Json });
  if (claimError || !claim) throw new Error('The investigation could not be started.');
  return claim as unknown as { status: 'cached' | 'claimed' | 'limit'; row?: Investigation };
}
export async function saveInvestigation(id: string, result: import('./agent/agent/types').Result, error: string | null = null) {
  const { error: saveError } = await supabaseAdmin.from('report_investigations').update({ status: error ? 'error' : 'done', result: result as unknown as Json, error,
    updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'running');
  if (saveError) throw new Error('The investigation completed but could not be saved.');
}