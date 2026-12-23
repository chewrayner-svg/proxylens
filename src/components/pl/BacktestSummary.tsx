/* Cumulative Phase 0 backtest: 10 companies that blew up vs 3 peers each (40 filings), scored point-in-time.
   Data: src/data/backtest/phase0.json, produced by proxylens/backtest/phase0.py (names hidden, verified quotes only). */
import { Link } from "@tanstack/react-router";
import raw from "@/data/backtest/phase0.json";

type Entry = {
  company: string; ticker: string | null; form: string; filing_date: string; url: string;
  score: number; grade: string; quotes_verified: number; quotes_total: number;
  areas: Record<string, number>; top_flags: { severity: string; area: string; title: string }[];
};
type Case = { id: string; name: string; as_of: string; event: string; peer_note: string | null; blowup: Entry; peers: Entry[] };
const data = raw as unknown as { model: string; cases: Case[] };
const AREAS = ["Conflicts", "Board", "Control", "Key person", "Pay", "Audit", "Responsiveness"] as const;

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const CASES = data.cases.map((c) => {
  const peerAvg = avg(c.peers.map((p) => p.score));
  return { ...c, peerAvg, gap: c.blowup.score - peerAvg, lowest: c.peers.every((p) => c.blowup.score < p.score) };
});
const N = CASES.length;
const LOWEST = CASES.filter((c) => c.lowest).length;
const BELOW_AVG = CASES.filter((c) => c.gap < 0).length;
const AVG_GAP = avg(CASES.map((c) => c.gap));
const AREA_GAPS = AREAS.map((a) => ({
  area: a,
  gap: avg(CASES.map((c) => (c.blowup.areas[a] ?? 0) - avg(c.peers.map((p) => p.areas[a] ?? 0)))),
}));
// Chance a random pick is the lowest of 4 is 1/4: probability of >= LOWEST such cases out of N.
const choose = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
const P_LOWEST = Array.from({ length: N - LOWEST + 1 }, (_, i) => LOWEST + i).reduce((s, k) => s + choose(N, k) * 0.25 ** k * 0.75 ** (N - k), 0);
const FILINGS = N * 4;
const severeConflict = (e: Entry) => e.top_flags.some((f) => f.severity === "high" && f.area === "Conflicts");
const CONFLICT_BLOWUPS = CASES.filter((c) => severeConflict(c.blowup)).length;
const CONFLICT_PEERS = CASES.flatMap((c) => c.peers).filter(severeConflict).length;

function Stat({ value, label, note }: { value: string; label: string; note?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-sm">{label}</p>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function ScoreChip({ e, strong }: { e: Entry; strong?: boolean }) {
  return (
    <a href={e.url} target="_blank" rel="noreferrer" title={`${e.company} · ${e.form} filed ${e.filing_date}`}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs tabular-nums hover:bg-muted ${strong ? "font-semibold" : ""}`}>
      {e.ticker ?? "Blow-up"} <span className={strong ? "" : "text-muted-foreground"}>{e.score}</span>
    </a>
  );
}

export function BacktestSummary() {
  const maxGap = Math.max(...AREA_GAPS.map((a) => Math.abs(a.gap)), 1);
  return (
    <div className="space-y-8">
      <div className="space-y-3 leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Question:</strong> would ProxyLens have scored companies lower <em>before</em> their trouble went public?
          We took {N} companies that later collapsed or lost most of their value, scored the last filing each made before the news broke, and
          compared it with 3 similar companies' filings from the same period: {FILINGS} filings in all.
        </p>
        <p className="text-sm">
          Company and executive names were hidden from the AI, so it couldn't simply remember what happened. Only findings whose quote was
          verified word for word against the filing count towards the score. Scored with {data.model}.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat value={`${LOWEST} of ${N}`} label="scored lowest of their group of 4" note={`A coin flip gives about ${(N / 4).toFixed(1)} (p ≈ ${P_LOWEST.toFixed(2)})`} />
        <Stat value={`${BELOW_AVG} of ${N}`} label="scored below their peers' average" />
        <Stat value={`${AVG_GAP > 0 ? "+" : ""}${AVG_GAP.toFixed(0)} pts`} label="average gap to peers" note="Out of 100" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded-lg border border-good/30 bg-good/5 p-5">
          <h3 className="font-semibold">Caught: control and conflict failures</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            WeWork, Luckin, Nikola, Lordstown and Carvana scored clearly lowest. Their filings showed founder control, few independent directors
            and related-party deals: exactly what the rules look for.
          </p>
        </article>
        <article className="rounded-lg border border-bad/30 bg-bad/5 p-5">
          <h3 className="font-semibold">Missed: accounting fraud and balance-sheet risk</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Super Micro, MiMedx, Valeant, SVB and Silvergate looked normal or better than peers. Their problems weren't in the governance
            structure. Super Micro's filing <em>did</em> raise a high-severity conflict (a CEO loan linked to a supplier's family), but the overall
            score averaged it away. Reports now show verified high-severity conflicts as a separate alert. In this test it would have fired
            for {CONFLICT_BLOWUPS} of {N} blow-ups and {CONFLICT_PEERS} of {N * 3} peers, but we added it after seeing these results, so that isn't
            independent evidence.
          </p>
        </article>
      </div>

      <div>
        <h3 className="font-semibold">Where blow-ups differed most</h3>
        <p className="mt-1 text-xs text-muted-foreground">Area score, blow-up minus peer average. Negative means the blow-up looked worse.</p>
        <div className="mt-3 space-y-1.5">
          {AREA_GAPS.map(({ area, gap }) => (
            <div key={area} className="grid grid-cols-[110px_1fr_48px] items-center gap-3 text-sm">
              <span>{area}</span>
              <div className="relative h-3 rounded bg-muted">
                <div className="absolute inset-y-0 left-1/2 w-px bg-foreground/20" />
                <div className={`absolute inset-y-0 rounded ${gap < 0 ? "bg-bad/70" : "bg-good/70"}`}
                  style={gap < 0 ? { right: "50%", width: `${(Math.abs(gap) / maxGap) * 50}%` } : { left: "50%", width: `${(gap / maxGap) * 50}%` }} />
              </div>
              <span className="text-right tabular-nums">{gap > 0 ? "+" : ""}{gap.toFixed(0)}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-semibold">All {N} cases</h3>
        <div className="mt-3 divide-y rounded-lg border bg-card">
          {CASES.map((c) => (
            <details key={c.id} className="group px-4 py-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2">
                <span className="w-32 font-medium">{c.name}</span>
                <ScoreChip e={c.blowup} strong />
                <span className="text-xs text-muted-foreground">vs</span>
                <span className="flex flex-wrap gap-1">{c.peers.map((p) => <ScoreChip key={p.url} e={p} />)}</span>
                <span className={`ml-auto text-sm tabular-nums ${c.gap < 0 ? "text-bad" : "text-muted-foreground"}`}>{c.gap > 0 ? "+" : ""}{c.gap.toFixed(0)}</span>
                <span className={`w-20 text-right text-xs ${c.lowest ? "font-medium text-bad" : "text-muted-foreground"}`}>{c.lowest ? "Lowest of 4" : "Not lowest"}</span>
              </summary>
              <div className="mt-3 space-y-2 pb-1 text-sm text-muted-foreground">
                <p><span className="text-foreground">What happened:</span> {c.event}</p>
                <p><span className="text-foreground">Filing scored:</span> <a className="underline underline-offset-4" href={c.blowup.url} target="_blank" rel="noreferrer">{c.blowup.form}, filed {c.blowup.filing_date}</a> · {c.blowup.quotes_verified}/{c.blowup.quotes_total} quotes verified</p>
                {c.blowup.top_flags.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-5">
                    {c.blowup.top_flags.map((f, i) => <li key={i}><span className={f.severity === "high" ? "font-medium text-bad" : "text-warn"}>{f.severity}</span> · {f.area}: {f.title}</li>)}
                  </ul>
                )}
                {c.peer_note && <p className="text-xs">Note: {c.peer_note}</p>}
                {c.id === "SMCI" && <p><Link to="/backtest/SMCI" className="text-brand underline underline-offset-4">Super Micro deep dive: three filings over time, compared with the short report</Link></p>}
              </div>
            </details>
          ))}
        </div>
      </div>

      <div className="rounded-lg bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">Read before quoting</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>These {N} companies were picked <em>because</em> they failed, and {N} is a small sample. This is a sanity check, not proof.</li>
          <li>Three of the five catches (Luckin, Nikola, Lordstown) compare an IPO or SPAC document with peers' annual proxies, which can flatter the gap. On annual proxies alone, only Carvana stood out.</li>
          <li>Peers were picked by sector, size and year; their own later share prices haven't been checked yet.</li>
          <li>These grades used {data.model}; live reports use Claude, so live grades can differ.</li>
          <li>Next: run the live grading on the random sample below, and keep a live quarterly watchlist.</li>
        </ul>
      </div>
    </div>
  );
}
