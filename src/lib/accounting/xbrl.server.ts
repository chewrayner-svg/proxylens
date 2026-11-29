import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Json } from '@/integrations/supabase/types';
import { secGet } from '@/lib/engine/edgar.server';
import { parseSic } from '@/lib/engine/sector';
import { cachedSecJson } from './sec-cache';
import { selectAnnualFacts } from './xbrl';
import type { AnnualFacts, AnnualOptions, CompanyFacts } from './xbrl';

export function accountingSecJson(url: string, userAgent: string): Promise<unknown> {
  return cachedSecJson(url, {
    now: Date.now,
    read: async key => {
      const { data, error } = await supabaseAdmin.from('sec_response_cache').select('payload, expires_at').eq('url', key).maybeSingle();
      if (error) throw new Error('The SEC response cache could not be read.');
      return data ? { payload: data.payload, expiresAt: Date.parse(data.expires_at) } : null;
    },
    write: async (key, payload, fetchedAt, expiresAt) => {
      const { error } = await supabaseAdmin.from('sec_response_cache').upsert({ url: key, payload: payload as Json,
        fetched_at: new Date(fetchedAt).toISOString(), expires_at: new Date(expiresAt).toISOString() });
      if (error) throw new Error('The SEC response could not be cached.');
    },
    reserve: async () => {
      const { data, error } = await supabaseAdmin.rpc('reserve_accounting_sec_request');
      if (error || !data) throw new Error('The SEC request budget is unavailable.');
      return Date.parse(data);
    },
    wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
    fetchJson: async key => (await secGet(key, userAgent)).json(),
  });
}
export async function loadAnnualFacts(ticker: string, options: AnnualOptions, userAgent: string): Promise<AnnualFacts> {
  const tickers = await accountingSecJson('https://www.sec.gov/files/company_tickers.json', userAgent) as
    Record<string, { cik_str: number; ticker: string; title: string }>;
  const company = Object.values(tickers).find(row => row.ticker.toUpperCase() === ticker);
  if (!company) throw new Error('This ticker was not found in the SEC company list.');
  const cik = String(company.cik_str).padStart(10, '0');
  const submissions = await accountingSecJson(`https://data.sec.gov/submissions/CIK${cik}.json`, userAgent) as { sic?: string | number };
  const facts = await accountingSecJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, userAgent) as CompanyFacts;
  if (!facts.facts || !facts.entityName || Number(facts.cik) !== company.cik_str) throw new Error('The SEC accounting response is incomplete.');
  return selectAnnualFacts(facts, parseSic(submissions.sic), options);
}