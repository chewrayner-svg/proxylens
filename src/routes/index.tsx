import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, FileSearch, Sparkles, ShieldCheck, Gauge, Search, Vote, FileText, Scale } from "lucide-react";
import { Shell, GradeBadge } from "@/components/pl/Shell";
import { reportList, getReport, formatDate, highCount, REPORTS } from "@/lib/reports";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ProxyLens — Know how your company is governed before you vote" },
      { name: "description", content: "Explainable, citation-verified governance analysis of proxy statements with voting guidance on every resolution." },
      { property: "og:title", content: "ProxyLens — Know how your company is governed" },
      { property: "og:description", content: "Explainable, citation-verified proxy voting guidance for ordinary shareholders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const STEPS = [
  { icon: FileSearch, t: "Fetch the proxy", d: "We pull the latest proxy statement straight from SEC EDGAR." },
  { icon: Sparkles, t: "AI reads it against a policy", d: "Every section is checked against a published governance policy." },
  { icon: ShieldCheck, t: "Every quote verified", d: "Each cited quote is matched verbatim against the filing." },
  { icon: Gauge, t: "Transparent score & guidance", d: "A rules-based score and a clear vote on every resolution." },
];
const WHY = [
  { icon: Vote, t: "Retail investors can vote", d: "Retail investors are increasingly able to vote their own shares through pass-through voting." },
  { icon: FileText, t: "Proxies are long", d: "Proxy statements run to ~100 pages of dense legal and financial text." },
  { icon: Scale, t: "Advisers are opaque", d: "Traditional proxy advisers are expensive and opaque about how they reach conclusions." },
];

function Home() {
  const [q, setQ] = useState("");
  const [miss, setMiss] = useState(false);
  const nav = useNavigate();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = getReport(q);
    if (r) nav({ to: "/report/$ticker", params: { ticker: r.meta.ticker } });
    else setMiss(true);
  };
  return (
    <Shell dark>
      <section className="hero-glow text-navy-foreground">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <p className="animate-fade-up mb-4 inline-flex rounded-full border border-navy-foreground/15 px-3 py-1 text-xs text-navy-foreground/80">Independent · Explainable · Verified</p>
          <h1 className="animate-fade-up max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Know how your company is governed before you vote.</h1>
          <p className="animate-fade-up mt-6 max-w-2xl text-base text-navy-foreground/75 sm:text-lg">ProxyLens reads a company's proxy statement from SEC EDGAR, checks it against a published governance policy, and tells you how to vote on every resolution. Every claim links to a verified quote from the filing.</p>
          <form onSubmit={submit} className="animate-fade-up mt-8 max-w-lg">
            <div className="flex gap-2 rounded-xl bg-navy-foreground/10 p-1.5 ring-1 ring-navy-foreground/15 focus-within:ring-brand">
              <div className="flex flex-1 items-center gap-2 pl-3">
                <Search className="h-4 w-4 text-navy-foreground/60" />
                <input value={q} onChange={(e) => { setQ(e.target.value); setMiss(false); }} placeholder="Enter a ticker, e.g. TSLA" aria-label="Ticker"
                  className="w-full bg-transparent py-2 uppercase placeholder:normal-case placeholder:text-navy-foreground/50 focus:outline-none" />
              </div>
              <button className="rounded-lg bg-brand px-4 text-sm font-medium text-on-grade transition hover:opacity-90">Analyse</button>
            </div>
            {miss && <p role="status" className="mt-3 text-sm text-grade-c">Live analysis runs on our analysis engine. Demo reports available: {Object.keys(REPORTS).join(", ")}.</p>}
          </form>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:px-6">
        <section id="reports" className="scroll-mt-20">
          <h2 className="text-2xl font-semibold tracking-tight">Available reports</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {reportList().map((r, i) => (
              <Link key={r.meta.ticker} to="/report/$ticker" params={{ ticker: r.meta.ticker }} style={{ animationDelay: `${i * 80}ms` }}
                className="animate-fade-up group rounded-2xl border bg-card p-6 shadow-soft transition hover:-translate-y-0.5 hover:shadow-elevated">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold tracking-wider text-muted-foreground">{r.meta.ticker}</div>
                    <div className="mt-1 text-lg font-semibold">{r.meta.company}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{r.meta.form} filed {formatDate(r.meta.filing_date)}</div>
                  </div>
                  <GradeBadge grade={r.score.grade} />
                </div>
                <div className="mt-6 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl font-semibold tabular-nums">{r.score.overall}<span className="text-base text-muted-foreground">/100</span></span>
                    <span className="rounded-full bg-bad/10 px-2.5 py-1 text-xs font-medium text-bad">{highCount(r)} high-risk findings</span>
                  </div>
                  <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-2xl border bg-card p-5 shadow-soft">
                <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand"><s.icon className="h-5 w-5" /></span><span className="text-xs font-medium text-muted-foreground">Step {i + 1}</span></div>
                <h3 className="mt-4 font-semibold">{s.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-3xl bg-navy p-8 text-navy-foreground sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight">Why it matters</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            {WHY.map((w) => (
              <div key={w.t}><w.icon className="h-6 w-6 text-brand" /><h3 className="mt-3 font-semibold">{w.t}</h3><p className="mt-1 text-sm text-navy-foreground/70">{w.d}</p></div>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
