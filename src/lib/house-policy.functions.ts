import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { FACTS_VERSION } from './house-policy/facts';
import type { Report } from './report-types';
// One-time facts upgrade only. Never a user-controlled rerun or a new judgement on cached reports.
export const upgradePublicFacts=createServerFn({method:'POST'})
  .inputValidator(d=>z.object({ticker:z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/)}).parse(d))
  .handler(async({data})=>{
    const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
    const {data:row,error}=await supabaseAdmin.from('reports').select('report,status,updated_at').eq('ticker',data.ticker).maybeSingle();
    if(error||row?.status!=='done'||!row.report)throw new Error('A completed public report is required.');
    const report=row.report as unknown as Report;
    if(report.facts_meta?.version===FACTS_VERSION)return {status:'cached' as const,...report.facts_meta};
    if(report.meta.ticker!==data.ticker||report.meta.form!=='DEF 14A'||!/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\//.test(report.meta.url))throw new Error('Only verified public SEC filings can be upgraded.');
    const sec=process.env['SEC_USER_AGENT'];
    const key=process.env['ANTHROPIC_API_KEY_2']||process.env['anthrpic_API_Key_2'];
    if(!sec||!key)throw new Error('SEC access and the second Anthropic key are required.');
    // Claim without discarding the completed report. An unfinished claim expires after ten minutes.
    const pending=report.facts_pending_at;
    if(pending&&Date.now()-Date.parse(pending)<600000)return {status:'running' as const};
    const claimed={...report,facts_pending_at:new Date().toISOString()};
    const {data:claim,error:claimError}=await supabaseAdmin.from('reports').update({report:claimed as never}).eq('ticker',data.ticker).eq('updated_at',row.updated_at).select('updated_at').maybeSingle();
    if(claimError)throw new Error('Unable to claim fact extraction.');
    if(!claim)return {status:'running' as const};
    try {
      const {secGet,htmlToPages}=await import('./engine/edgar.server');
      const {extractPublicFacts}=await import('./house-policy/facts.server');
      const pages=htmlToPages(await(await secGet(report.meta.url,sec)).text());
      const extracted=await extractPublicFacts({company:report.meta.company,ticker:report.meta.ticker,cik:'',form:report.meta.form,filing_date:report.meta.filing_date,url:report.meta.url,pages},key,report);
      const {facts_pending_at: _pending,...original}=report;
      const updated={...original,...extracted};
      const {data:saved,error:saveError}=await supabaseAdmin.from('reports').update({report:updated as never}).eq('ticker',data.ticker).eq('updated_at',claim.updated_at).select('ticker').maybeSingle();
      if(saveError||!saved)throw new Error('The report changed during fact extraction. Please retry.');
      return {status:'done' as const,...extracted.facts_meta};
    } catch(e) {
      await supabaseAdmin.from('reports').update({report:report as never}).eq('ticker',data.ticker).eq('updated_at',claim.updated_at);
      throw e;
    }
  });
