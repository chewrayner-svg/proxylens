import { createFileRoute, Link } from "@tanstack/react-router";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { Shell, GradeBadge, Section } from "@/components/pl/Shell";
import { evaluateReport } from "@/lib/house-policy/evaluate";
import { DEFAULT_POLICY } from "@/lib/house-policy/policy";
import type { Report } from "@/lib/report-types";

// Point-in-time runs saved by scripts/backtest-smci.ts; only filings that actually ran appear.
const RUNS = Object.entries(import.meta.glob<Report>("../data/backtest/SMCI-*.json", { eager: true, import: "default" }))
  .map(([path, r]) => ({ date: path.match(/SMCI-(.+)\.json$/)?.[1] ?? "", r }))
  .sort((a, b) => a.date.localeCompare(b.date));
const EXPECTED = [
  { date: "2022-04-13", label: "DEF 14A filed 13 Apr 2022" },
  { date: "2023-04-14", label: "DEF 14A filed 14 Apr 2023" },
  { date: "2023-12-08", label: "DEF 14A filed 8 Dec 2023" },
];

const PRICES: { m: string; label: string; p: number | null }[] = [
  { m: "2022-04", label: "Apr 2022 proxy", p: null },
  { m: "2023-04", label: "Apr 2023 proxy", p: null },
  { m: "2023-12", label: "Dec 2023 proxy", p: null },
  { m: "2024-01", label: "Jan 2024", p: 29 },
  { m: "2024-03", label: "Mar 2024 peak", p: 114 },
  { m: "2024-07", label: "Jul 2024", p: 71 },
  { m: "2024-09", label: "Early Sep 2024", p: 39 },
  { m: "2024-11", label: "Nov 2024 trough", p: 25 },
  { m: "2025-02", label: "Feb 2025", p: 56 },
  { m: "2026-11", label: "Nov 2026", p: 24 },
];
const TIMELINE = [
  ["Jan 2024 → Mar 2024", "~$29 → peak ~$114 (+290%)"],
  ["Jul 2024", "EY raises governance and internal-control concerns with the audit committee (~$71)"],
  ["27–28 Aug 2024", "Hindenburg short report; next day the 10-K is delayed and the stock falls 25% (~$39 early Sep)"],
  ["Oct 2024", "EY resigns, \"unwilling to be associated with the financial statements prepared by management\""],
  ["Nov 2024", "Trough ~$25 (−78% from peak); BDO appointed"],
  ["Dec 2024 – Feb 2025", "Special committee finds no misconduct; late reports filed, relief spike ~$56"],
  ["Nov 2026", "~$24"],
];

export const Route = createFileRoute("/backtest/SMCI")({
  head: () => ({ meta: [{ title: "Backtest: Super Micro Computer (SMCI) · ProxyLens" }, { name: "description", content: "Point-in-time ProxyLens runs on Super Micro's 2022–2023 proxies, and what happened next." }] }),
  component: BacktestPage,
});

function BacktestPage() {
  return (
    <Shell>
      <div className="mx-auto max-w-5xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
        <header className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Case study</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">Backtest: Super Micro Computer (SMCI)</h1>
          <p className="max-w-3xl text-muted-foreground">Each run below uses only that proxy statement, exactly as ProxyLens analyses filings today. Nothing that happened later is fed in.</p>
        </header>

        <Section title="1. Point-in-time runs">
          <div className="space-y-6">
            {EXPECTED.map((e) => {
              const run = RUNS.find((x) => x.date === e.date);
              if (!run) return <div key={e.date} className="rounded-lg border bg-card p-5"><p className="font-medium">{e.label}</p><p className="mt-1 text-sm text-muted-foreground">Not run yet: no saved result for this filing, so no grade is shown.</p></div>;
              const r = evaluateReport(run.r, DEFAULT_POLICY);
              const fired = r.flags.filter((f) => f.severity !== "positive");
              return (
                <div key={e.date} className="rounded-lg border bg-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{e.label}</p>
                      <a href={run.r.meta.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">Open filing on SEC EDGAR<ExternalLink className="h-3 w-3" /></a>
                    </div>
                    <GradeBadge grade={r.score.grade} score={r.score.overall} {...(r.score.coverage ? { coverage: r.score.coverage } : {})} />
                  </div>
                  <p className="mt-4 text-sm font-medium">Rules that fired ({fired.length})</p>
                  <ul className="mt-2 space-y-3">
                    {fired.map((f, i) => (
                      <li key={i} className="rounded-md border bg-background p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs uppercase text-muted-foreground">{f.severity}</span>
                          <span className="text-sm font-semibold">{f.title}</span>
                          {f.verified ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" />Quote verified · p.{f.page}</span> : <span className="text-xs text-muted-foreground">Quote not verified · p.{f.page}</span>}
                        </div>
                        {f.evidence_quote && <blockquote className="mt-2 border-l-2 pl-3 text-sm italic">"{f.evidence_quote}"</blockquote>}
                      </li>
                    ))}
                    {fired.length === 0 && <li className="text-sm text-muted-foreground">No rules fired on this filing.</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </Section>

        <Section title="2. What happened next">
          <div className="rounded-lg border bg-card p-4 sm:p-6">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={PRICES} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="m" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis tickFormatter={(v) => `$${v}`} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" width={44} />
                  <Tooltip formatter={(v) => [`~$${v}`, "Close"]} labelFormatter={(_, p) => p[0]?.payload.label ?? ""} />
                  {["2022-04", "2023-04", "2023-12"].map((m) => <ReferenceLine key={m} x={m} stroke="var(--primary)" strokeDasharray="4 4" label={{ value: "Proxy", fontSize: 10, position: "top", fill: "var(--muted-foreground)" }} />)}
                  <Line connectNulls type="monotone" dataKey="p" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Source: public reporting; Yahoo Finance weekly closes, split-adjusted. Dashed lines mark the proxy filing dates.</p>
            <ol className="mt-6 space-y-3 border-l pl-4">
              {TIMELINE.map(([d, t]) => <li key={d} className="text-sm"><span className="font-medium">{d}:</span> {t}</li>)}
            </ol>
            <p className="mt-4 text-sm text-muted-foreground">No new fraud has been proven; this was a governance and auditor-trust collapse.</p>
          </div>
        </Section>

        <Section title="3. Takeaways">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ["Right about the risk", "Every issue that mattered in 2024 was in the filings or public record beforehand."],
              ["No timing signal", "Avoiding SMCI in Jan 2024 meant missing a ~4x rally. Use the grade for position sizing and left-tail risk, not for shorting."],
              ["Next: event monitoring", "The triggers sat outside the proxy. Roadmap: watch auditor changes (8-K Item 4.01), late-filing notices (NT 10-K), and short reports, and raise an alert when they hit a company that already has a weak governance grade."],
            ].map(([t, b]) => <div key={t} className="rounded-lg border bg-card p-5"><p className="font-semibold">{t}</p><p className="mt-2 text-sm text-muted-foreground">{b}</p></div>)}
          </div>
        </Section>

        <p className="text-xs text-muted-foreground">Method: point-in-time: each run uses only that filing. Forward returns vs SOXX at 12 and 24 months are to be added. A fair backtest also needs control companies with similar family related-party flags that did not blow up; this page is one worked example, not proof. <Link to="/methodology" className="underline">Methodology</Link></p>
      </div>
    </Shell>
  );
}
