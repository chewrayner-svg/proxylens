import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import type { Investigation } from './investigation';

export const getInvestigations = createServerFn({ method: 'GET' })
  .inputValidator(input => z.object({ ticker: z.string().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/), reportUrl: z.string().optional() }).parse(input))
  .handler(async ({ data }): Promise<Investigation[]> => {
    const key = process.env['SUPABASE_PUBLISHABLE_KEY'], url = process.env['SUPABASE_URL'];
    if (!key || !url) throw new Error('Public investigation storage is unavailable.');
    const client = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers); if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key); return fetch(input, { ...init, headers });
    } } });
    let query = client.from('report_investigations').select('id,ticker,report_url,parent_id,depth,title,seed,status,result,error').eq('ticker', data.ticker).order('created_at');
    if (data.reportUrl) query = query.eq('report_url', data.reportUrl);
    const { data: rows, error } = await query;
    if (error) throw new Error('Saved investigations could not be loaded.');
    return rows as unknown as Investigation[];
  });