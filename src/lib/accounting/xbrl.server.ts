import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Json } from '@/integrations/supabase/types';
import { secGet } from '@/lib/engine/edgar.server';
import { parseSic } from '@/lib/engine/sector';
import { cachedSecJson } from './sec-cache';
import { assessAccounting, type AccountingAssessment } from './assess';
import { filingRows, type FilingColumns } from './events';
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
async function findCompany(ticker: string, userAgent: string) {
  const tickers = await accountingSecJson('https://www.sec.gov/files/company_tickers.json', userAgent) as
    Record<string, { cik_str: number; ticker: string; title: string }>;
  const company = Object.values(tickers).find(row => row.ticker.toUpperCase() === ticker);
  if (!company) throw new Error('This ticker was not found in the SEC company list.');
  return { cik: String(company.cik_str).padStart(10, '0'), cikNumber: company.cik_str, title: company.title };
}
export async function loadAnnualFacts(ticker: string, options: AnnualOptions, userAgent: string): Promise<AnnualFacts> {
  const { cik, cikNumber } = await findCompany(ticker, userAgent);
  const submissions = await accountingSecJson(`https://data.sec.gov/submissions/CIK${cik}.json`, userAgent) as { sic?: string | number };
  const facts = await accountingSecJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, userAgent) as CompanyFacts;
  if (!facts.facts || !facts.entityName || Number(facts.cik) !== cikNumber) throw new Error('The SEC accounting response is incomplete.');
  return selectAnnualFacts(facts, parseSic(submissions.sic), options);
}export async function loadAccountingAssessment(ticker: string, userAgent: string, asOf: string): Promise<AccountingAssessment> {
  const { cik, title } = await findCompany(ticker, userAgent);
  const submissions = await accountingSecJson(`https://data.sec.gov/submissions/CIK${cik}.json`, userAgent) as
    { sic?: string | number; filings?: { recent?: FilingColumns; files?: unknown[] } };
  const recent = submissions.filings?.recent;
  if (!recent) throw new Error('The SEC filing history is incomplete.');
  const filings = filingRows(recent);
  // Newer listings and some foreign filers have no XBRL facts; the filing checks still apply to them.
  const facts = await accountingSecJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, userAgent)
    .catch((error: unknown) => {
      if (error instanceof Error && /SEC EDGAR returned 404\b/.test(error.message)) return null;
      throw error;
    }) as CompanyFacts | null;
  // SEC splits long histories into extra files; only the span covered by the first file is claimed as checked.
  const oldest = filings.at(-1)?.filed ?? asOf;
  return assessAccounting({ cik, company: title, sic: parseSic(submissions.sic), facts: facts?.facts ? facts : null,
    filings, filingsCoveredFrom: submissions.filings?.files?.length ? oldest : '0000-01-01', asOf });
}
