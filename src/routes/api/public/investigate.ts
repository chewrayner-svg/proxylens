import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import type { InvestigationMessage } from '@/lib/investigation';
import type { Result } from '@/lib/agent/agent/types';

const Body = z.object({ ticker: z.string().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/), title: z.string().min(1).max(500).optional(),
  quote: z.string().max(20000).optional(), parentId: z.string().regex(/^[a-f0-9]{64}$/).optional(), lead: z.string().min(1).max(500).optional() })
  .refine(input => input.parentId ? Boolean(input.lead) : Boolean(input.title && input.quote));
export const Route = createFileRoute('/api/public/investigate')({ server: { handlers: {
  POST: async ({ request }) => {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: 'Invalid investigation request.' }, { status: 400 });
    const secUserAgent = process.env['SEC_USER_AGENT'];
    const deepseekKey = process.env['DEEPSEEK_API_KEY'] || process.env['Deepseek_API'];
    const anthropicKey = process.env['ANTHROPIC_API_KEY_2'] || process.env['anthrpic_API_Key_2'];
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!secUserAgent || !url || !key) return Response.json({ error: 'Public research is not configured.' }, { status: 503 });
    const { prepareInvestigation, saveInvestigation } = await import('@/lib/investigation.server');
    let claim: Awaited<ReturnType<typeof prepareInvestigation>>;
    try { claim = await prepareInvestigation({ ticker: parsed.data.ticker,
      ...(parsed.data.title ? { title: parsed.data.title } : {}), ...(parsed.data.quote ? { quote: parsed.data.quote } : {}),
      ...(parsed.data.parentId ? { parentId: parsed.data.parentId } : {}), ...(parsed.data.lead ? { lead: parsed.data.lead } : {}),
    }, { url, key }); }
    catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'This investigation is unavailable.' }, { status: 400 }); }
    if (claim.status === 'limit') return Response.json({ error: 'Limit reached' }, { status: 429 });
    const run = claim.row;
    if (!run) return Response.json({ error: 'This investigation is unavailable.' }, { status: 500 });
    const encoder = new TextEncoder(); let disconnected = false;
    const stream = new ReadableStream({
      async start(controller) {
        const emit = (message: InvestigationMessage) => { if (!disconnected) { try { controller.enqueue(encoder.encode(JSON.stringify(message) + '\n')); } catch { disconnected = true; } } };
        if (claim.status === 'cached') { emit({ kind: 'cached', run }); controller.close(); return; }
        emit({ kind: 'started', run });
        const partial: Result = { ticker: run.ticker, startedAt: new Date().toISOString(), provider: '', seeds: [run.seed], outcomes: [], steps: [], findings: [], edges: [], summary: '', usage: { toolCalls: 0, findingAttempts: 0, seconds: 0 } };
        try {
          const { runSingleInvestigation } = await import('@/lib/agent-run.server');
          const result = await runSingleInvestigation(run.ticker, run.seed, { secUserAgent, deepseekKey, anthropicKey }, message => {
            if (message.kind === 'step') partial.steps.push(message.event);
            if (message.kind === 'finding') { partial.findings.push(message.finding); if (message.edge) partial.edges.push(message.edge); }
            emit(message);
          });
          const stopped = result.summary.startsWith('Stopped early:') ? 'The research time or provider limit was reached.' : null;
          await saveInvestigation(run.id, result, stopped);
          emit({ kind: 'result', result });
          if (stopped) emit({ kind: 'error', message: stopped });
        } catch (error) {
          console.error('Single investigation stopped', error);
          const message = 'The research service could not finish this investigation.';
          await saveInvestigation(run.id, partial, message).catch(() => {});
          emit({ kind: 'error', message });
        } finally { if (!disconnected) controller.close(); }
      },
      cancel() { disconnected = true; },
    });
    return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
  },
} } });