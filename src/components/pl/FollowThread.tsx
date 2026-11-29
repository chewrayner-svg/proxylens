import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Play, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/pl/Shell";
import type { Flag } from "@/lib/report-types";
import type { Finding, Outcome, Result, Seed, StepEvent } from "@/lib/agent/agent/types";
import tslaTrace from "@/data/traces/TSLA-deepseek-real.json";

const TRACES: Record<string, Result> = { TSLA: tslaTrace as unknown as Result };

const OUTCOME: Record<Outcome["outcome"], { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  context_added: { label: "Context added", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  nothing_found: { label: "Nothing found", cls: "bg-muted text-muted-foreground" },
};

type Mode = { kind: "replay"; date: string } | { kind: "live"; provider: string };

export function buildSeeds(flags: Flag[]): Seed[] {
  return flags
    .filter((f) => f.severity === "high" || f.severity === "medium")
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1))
    .slice(0, 4)
    .map((f, i) => ({ id: `s${i + 1}`, flag: `${f.title}. ${f.explanation}${f.evidence_quote ? ` Evidence: "${f.evidence_quote}"` : ""}`.slice(0, 1500) }));
}

export function FollowThread({ ticker, flags }: { ticker: string; flags: Flag[] }) {
  const trace = TRACES[ticker];
  const [mode, setMode] = useState<Mode | null>(null);
  const [steps, setSteps] = useState<StepEvent[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [seeds, setSeeds] = useState<Seed[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Result["usage"] | null>(null);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);
  const liveSeeds = buildSeeds(flags);

  function reset() {
    cancel.current();
    setSteps([]); setFindings([]); setOutcomes([]); setError(null); setUsage(null);
  }

  function replay() {
    if (!trace) return;
    reset();
    setSeeds(trace.seeds);
    setMode({ kind: "replay", date: new Date(trace.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) });
    setRunning(true);
    let i = 0; let stopped = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    cancel.current = () => { stopped = true; timers.forEach(clearTimeout); };
    const tick = () => {
      if (stopped) return;
      const ev = trace.steps[i++];
      if (!ev) { setOutcomes(trace.outcomes); setUsage(trace.usage); setRunning(false); return; }
      setSteps((s) => [...s, ev]);
      if (ev.type === "finding") {
        const shown = trace.steps.slice(0, i).filter((s) => s.type === "finding").length;
        setFindings(trace.findings.slice(0, shown));
      }
      timers.push(setTimeout(tick, 300 + Math.random() * 200));
    };
    tick();
  }

  async function live() {
    reset();
    setSeeds(liveSeeds);
    setMode({ kind: "live", provider: "DeepSeek" });
    setRunning(true);
    const ctrl = new AbortController();
    cancel.current = () => ctrl.abort();
    try {
      const res = await fetch("/api/agent-run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ticker, seeds: liveSeeds }), signal: ctrl.signal });
      if (!res.ok || !res.body) throw new Error("The research agent is unavailable right now.");
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let done = false;
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        buf += dec.decode(chunk.value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.kind === "provider") setMode({ kind: "live", provider: msg.provider });
          else if (msg.kind === "step") setSteps((s) => [...s, msg.event]);
          else if (msg.kind === "result") { done = true; const r = msg.result as Result; setFindings(r.findings); setOutcomes(r.outcomes); setUsage(r.usage); }
          else if (msg.kind === "error") throw new Error(msg.message);
        }
      }
      if (!done) throw new Error("The run stopped before finishing.");
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "The research agent could not finish this run.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Section title="Follow the thread" id="follow-thread">
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">The agent gathers, the rules judge: it searches SEC filings for evidence behind each red flag and only records findings whose quotes are verified word for word. It never changes the grade.</p>
      <div className="print-hidden flex flex-wrap gap-2">
        {trace && <Button variant="outline" onClick={replay} disabled={running}><Play className="h-4 w-4" />Replay saved run</Button>}
        <Button onClick={() => void live()} disabled={running || liveSeeds.length === 0}><Search className="h-4 w-4" />Investigate red flags</Button>
      </div>
      {liveSeeds.length === 0 && !trace && <p className="mt-2 text-sm text-muted-foreground">No high- or medium-severity findings to investigate.</p>}
      {mode && (
        <div className="mt-6 rounded-lg border bg-card p-4 sm:p-6">
          <p className="mb-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {mode.kind === "replay" ? `Replay of a recorded run · DeepSeek · ${mode.date}` : `Live run · ${mode.provider}`}
            {running && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
          </p>
          <ol className="space-y-3 border-l pl-4">
            {steps.map((s, i) => {
              const f = s.type === "finding" ? findings[steps.slice(0, i + 1).filter((x) => x.type === "finding").length - 1] : undefined;
              return (
                <li key={i} className="relative">
                  <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${s.type === "finding" ? "bg-emerald-600" : s.type === "rejected" ? "bg-red-500" : "bg-muted-foreground/50"}`} />
                  <p className="text-sm">{s.summary}</p>
                  {f && <FindingCard f={f} />}
                </li>
              );
            })}
          </ol>
          {error && (
            <div className="mt-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
              {error}{trace && <> <button className="underline" onClick={replay}>Replay saved run instead</button></>}
            </div>
          )}
          {outcomes.length > 0 && (
            <div className="mt-6 space-y-2">
              <p className="text-sm font-medium">Red-flag outcomes</p>
              {outcomes.map((o) => (
                <div key={o.seedId} className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
                  <span className={`w-fit shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${OUTCOME[o.outcome].cls}`}>{OUTCOME[o.outcome].label}</span>
                  <p className="min-w-0 text-sm text-muted-foreground"><span className="text-foreground">{seeds.find((s) => s.id === o.seedId)?.flag.split(". ")[0]}</span> — {o.note}</p>
                </div>
              ))}
              {usage && <p className="pt-2 text-xs text-muted-foreground">{usage.toolCalls} research calls · {usage.seconds.toFixed(0)}s · {findings.length} verified findings</p>}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

function FindingCard({ f }: { f: Finding }) {
  return (
    <div className="mt-2 rounded-md border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">{f.title}</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><CheckCircle2 className="h-3 w-3" />Quote verified</span>
      </div>
      <blockquote className="mt-2 border-l-2 pl-3 text-sm italic">"{f.quote}"</blockquote>
      <a href={f.source.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        {f.source.company} · {f.source.form} · filed {f.source.filedAt} · page {f.source.page}<ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}
