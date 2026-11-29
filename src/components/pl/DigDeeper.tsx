import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ClientOnly } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { getInvestigations } from '@/lib/investigation.functions';
import { getNetwork } from '@/lib/network.functions';
import { canDigDeeper, canStartInvestigation, mergeInvestigationNetwork, newLeads, plainCopy, verifiedFindings, whatThisMeans } from '@/lib/investigation';
import type { Investigation, InvestigationMessage } from '@/lib/investigation';
import type { Flag } from '@/lib/report-types';
import type { Network } from '@/lib/network/types';
import type { Finding, Result } from '@/lib/agent/agent/types';

const Graph = lazy(() => import('@/components/network/RelationshipGraph'));
const EMPTY: Network = { people: [], orgs: [], edges: [], votes: [], builds: [] };
const Context = createContext<{ start: (flag: Flag) => void; busy: boolean } | null>(null);
const OUTCOMES = { confirmed: ['Confirmed', 'bg-good/10 text-good'], context_added: ['Context added', 'bg-brand/10 text-brand'], nothing_found: ['Nothing found', 'bg-muted text-muted-foreground'] } as const;
function emptyResult(run: Investigation): Result {
  return { ticker: run.ticker, startedAt: '', provider: '', seeds: [run.seed], steps: [], findings: [], edges: [], outcomes: [], summary: '', usage: { toolCalls: 0, seconds: 0, findingAttempts: 0 } };
}
export function DigDeeperButton({ flag }: { flag: Flag }) {
  const context = useContext(Context);
  if (!context || !canDigDeeper(flag)) return null;
  return <Button size="sm" variant="outline" className="print-hidden" disabled={context.busy} onClick={() => context.start(flag)}><Search className="h-3.5 w-3.5" />Dig deeper</Button>;
}
export function DigDeeperProvider({ ticker, reportUrl, children }: { ticker: string; reportUrl: string; children: ReactNode }) {
  const qc = useQueryClient();
  const [runs, setRuns] = useState<Investigation[]>([]);
  const [open, setOpen] = useState(false), [rootId, setRootId] = useState<string | null>(null), [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [provider, setProvider] = useState('');
  const lock = useRef(false), controller = useRef<AbortController | null>(null);
  const publicReport = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\//.test(reportUrl);
  const saved = useQuery({ queryKey: ['investigations', ticker, reportUrl], queryFn: () => getInvestigations({ data: { ticker, reportUrl } }), enabled: publicReport, staleTime: 60000,
    refetchInterval: open && runs.some(run => run.status === 'running') && !busy ? 3000 : false,
  });
  useEffect(() => { if (saved.data) setRuns(previous => [...saved.data, ...previous.filter(r => !saved.data.some(s => s.id === r.id))]); }, [saved.data]);
  useEffect(() => () => controller.current?.abort(), []);
  const base = useQuery({ queryKey: ['relationship-network'], queryFn: () => getNetwork(), enabled: open });
  const merged = useMemo(() => mergeInvestigationNetwork(base.data ?? EMPTY, runs), [base.data, runs]);
  const scoped: Network = { ...merged.network, edges: merged.network.edges.filter(e => e.company_ticker === ticker) };
  const researchConflicts = new Set(scoped.edges.filter(e => e.id.startsWith('research:') && e.edge_type !== 'affiliated_with').map(e => e.id));
  const root = runs.find(run => run.id === rootId);
  const visibleRuns = root ? [root, ...runs.filter(run => run.parent_id === root.id)] : [];
  const update = (id: string, fn: (run: Investigation) => Investigation) => setRuns(previous => previous.map(run => run.id === id ? fn(run) : run));

  async function investigate(request: { title?: string; quote?: string; parentId?: string; lead?: string }) {
    if (lock.current) return;
    const cached = runs.find(run => request.parentId ? run.parent_id === request.parentId && run.title === request.lead : !run.parent_id && run.title === request.title);
    if (cached) { if (!request.parentId) setRootId(cached.id); setOpen(true); setTitle(request.title ?? root?.title ?? request.lead ?? ''); setError(cached.error); if (cached.status === 'running') { void saved.refetch(); } return; }
    setOpen(true); setTitle(request.title ?? root?.title ?? request.lead ?? ''); setError(null);
    if (!canStartInvestigation(request.parentId ? 2 : 1, runs.length)) { setError('Limit reached'); return; }
    lock.current = true; setBusy(true);
    if (!request.parentId) setRootId(null);
    const abort = new AbortController(); controller.current = abort;
    let id: string | null = null; let finished = false;
    try {
      const response = await fetch('/api/public/investigate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker, ...request }), signal: abort.signal });
      if (!response.ok) { const body = await response.json().catch(() => null) as { error?: string } | null; throw new Error(body?.error ?? 'The investigation could not start.'); }
      if (!response.body) throw new Error('The research stream is unavailable.');
      const consume = (message: InvestigationMessage) => {
        if (message.kind === 'started' || message.kind === 'cached') {
          id = message.run.id;
          if (!request.parentId) setRootId(id);
          setRuns(previous => [...previous.filter(run => run.id !== message.run.id), message.run]);
          if (message.kind === 'cached') { finished = true; if (message.run.status === 'running') setError('An investigation is already running. Reopen shortly for the saved result.'); else setError(message.run.error); }
        } else if (message.kind === 'provider') setProvider(message.provider);
        else if (message.kind === 'step' && id) update(id, run => { const result = run.result ?? emptyResult(run); return { ...run, result: { ...result, steps: [...result.steps, message.event] } }; });
        else if (message.kind === 'finding' && id) update(id, run => { const result = run.result ?? emptyResult(run); return { ...run, result: { ...result, findings: [...result.findings, message.finding], edges: message.edge ? [...result.edges, message.edge] : result.edges } }; });
        else if (message.kind === 'result' && id) { finished = true; update(id, run => ({ ...run, status: 'done', result: message.result })); }
        else if (message.kind === 'error') { if (id) update(id, run => ({ ...run, status: 'error', error: message.message })); throw new Error(message.message); }
      };
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = '';
      while (true) { const chunk = await reader.read(); if (chunk.done) break; buffer += decoder.decode(chunk.value, { stream: true }); const lines = buffer.split('\n'); buffer = lines.pop() ?? ''; for (const line of lines) if (line.trim()) consume(JSON.parse(line) as InvestigationMessage); }
      buffer += decoder.decode(); if (buffer.trim()) consume(JSON.parse(buffer) as InvestigationMessage);
      if (!finished) throw new Error('The connection ended before the investigation finished.');
    } catch (problem) {
      if (!abort.signal.aborted) { const message = problem instanceof Error ? problem.message : 'The research service stopped.'; setError(message); if (id) update(id, run => ({ ...run, status: 'error', error: message })); }
    } finally { lock.current = false; setBusy(false); void qc.invalidateQueries({ queryKey: ['investigations'] }); void qc.invalidateQueries({ queryKey: ['investigation-map'] }); }
  }
  if (!publicReport) return <>{children}</>;
  return <Context.Provider value={{ start: flag => { void investigate({ title: flag.title, quote: flag.evidence_quote }); }, busy }}>
    {children}
    <Sheet open={open} onOpenChange={setOpen}><SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
      <SheetHeader className="pr-7 text-left"><SheetTitle className="break-words">Investigating: {plainCopy(title)}</SheetTitle><SheetDescription>Context only, does not change the grade</SheetDescription></SheetHeader>
      {(busy || visibleRuns.some(run => run.status === 'running')) && <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{provider || 'Investigation running'} · 8 research calls maximum</p>}
      {visibleRuns.map(run => <section key={run.id} className={`mt-6 min-w-0 ${run.parent_id ? 'ml-4 border-l-2 pl-4' : ''}`} aria-label={run.parent_id ? `Lead investigation: ${run.title}` : 'Flag investigation'}>
        {run.parent_id && <h3 className="mb-3 break-words font-semibold">{run.title}</h3>}
        <ol className="space-y-3 border-l pl-4" aria-label="Investigation steps" aria-live="polite">{run.result?.steps.map((step, index) => <li key={index} className="relative text-sm"><span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${step.type === 'finding' ? 'bg-good' : step.type === 'rejected' ? 'bg-bad' : 'bg-muted-foreground'}`} />{plainCopy(step.summary)}</li>)}</ol>
        <div className="mt-4 space-y-3">{run.result && verifiedFindings(run.result).map(finding => <InvestigationFinding key={finding.id} finding={finding} />)}</div>
        {run.result?.outcomes.map(outcome => <span key={outcome.seedId} className={`mt-4 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${OUTCOMES[outcome.outcome][1]}`}>{OUTCOMES[outcome.outcome][0]}</span>)}
        {run.status !== 'running' && run.result && <div className="mt-5 space-y-2"><h3 className="font-semibold">What this means</h3><p className="text-sm leading-relaxed">{plainCopy(whatThisMeans(run.result))}</p><p className="text-xs text-muted-foreground">Context only, does not change the grade</p>
          {newLeads(run.result).length > 0 && <><h3 className="pt-3 font-semibold">New leads</h3><ul className="space-y-2">{newLeads(run.result).map(lead => {
            const child = runs.find(child => child.parent_id === run.id && child.title === lead);
            const limited = run.depth >= 2 || (!child && runs.length >= 5);
            return <li key={lead} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"><span className="min-w-0 break-words">{lead}</span>{limited ? <span className="text-xs text-muted-foreground">Limit reached</span> : <Button size="sm" variant="outline" disabled={busy} onClick={() => { void investigate({ parentId: run.id, lead }); }}><Search className="h-3.5 w-3.5" />{child ? 'View investigation' : 'Dig deeper'}</Button>}</li>;
          })}</ul></>}
        </div>}
        {run.error && <p role="alert" className="mt-4 text-sm text-bad">Agent stopped: {plainCopy(run.error)}</p>}
      </section>)}
      {error && !visibleRuns.some(run => run.error === error) && <p role="alert" className="mt-4 text-sm text-bad">{error === 'Limit reached' ? error : `Agent stopped: ${plainCopy(error)}`}</p>}
      {scoped.edges.length > 0 && <section className="mt-8"><h3 className="mb-3 font-semibold">Board connections</h3><p className="mb-3 text-xs text-muted-foreground">{scoped.edges.filter(edge => edge.id.startsWith('research:')).length} verified research relationships added</p>
        <ClientOnly fallback={<p className="text-sm text-muted-foreground">Loading map...</p>}><Suspense fallback={<p className="text-sm text-muted-foreground">Loading map...</p>}><Graph network={scoped} conflictEdges={researchConflicts} highlight={[]} onSelect={() => {}} focus={null} pulseNodeIds={merged.addedNodeIds} /></Suspense></ClientOnly>
      </section>}
    </SheetContent></Sheet>
  </Context.Provider>;
}
function InvestigationFinding({ finding }: { finding: Finding }) {
  return <article className="rounded-md border bg-card p-4" aria-label="Verified investigation finding"><div className="flex flex-wrap items-start gap-2"><h4 className="min-w-0 flex-1 text-sm font-semibold">{plainCopy(finding.title)}</h4><span className="inline-flex items-center gap-1 text-xs text-good"><CheckCircle2 className="h-3.5 w-3.5" />Quote verified</span></div>
    <blockquote className="mt-3 whitespace-pre-wrap break-words border-l-2 pl-3 text-sm">{finding.quote}</blockquote>
    <a className="mt-3 inline-flex items-start gap-1 text-xs text-brand underline" href={finding.source.url} target="_blank" rel="noopener noreferrer">{finding.source.company} · {finding.source.form} · filed {finding.source.filedAt} · page {finding.source.page}<ExternalLink className="h-3.5 w-3.5 shrink-0" /></a>
  </article>;
}