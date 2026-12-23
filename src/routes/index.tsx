import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { searchPublicCompanies, type SearchHit } from "@/lib/public-sources.functions";
import { AlertTriangle, ArrowRight, FileSearch, Sparkles, ShieldCheck, Gauge, Search, User, Briefcase, Landmark, Network, Building2, SlidersHorizontal } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Shell, GradeBadge } from "@/components/pl/Shell";
import { reportList, formatDate, highCount, allReportsQuery, TICKER_RE } from "@/lib/reports";
import { usePolicyReports, useHousePolicy } from "@/lib/house-policy/context";
import { severeConflicts } from "@/lib/report-ux";
import { LensChip } from "@/components/pl/Lens";
import { asSector, sectorPercentile } from "@/lib/engine/sector";
import { HeroScene } from "@/components/pl/HeroScene";
import { CONTACT_EMAIL } from "@/lib/links";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ProxyLens — Institutional-grade governance research, for small-medium asset managers." },
      { name: "description", content: "Institutional-grade governance research, for small-medium asset managers. Board quality, pay, control, key-person risk and conflicts of interest, with every finding linked to the exact quote in the filing." },
      { property: "og:title", content: "ProxyLens — Institutional-grade governance research, for small-medium asset managers." },
      { property: "og:description", content: "Transparent, verified governance research for small and mid-sized asset managers, family offices and VC/PE funds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

const STEPS = [
  { icon: FileSearch, t: "We read the filing", d: "Proxy statements, annual reports, 20-Fs, prospectuses, fund filings and Companies House records." },
  { icon: Sparkles, t: "We check it against a published policy", d: "Or your own lens: Balanced, Founder-friendly or Strict stewardship." },
  { icon: ShieldCheck, t: "We verify every claim", d: "Each finding quotes the filing word for word, and we check the quote is really there." },
  { icon: Gauge, t: "You get the answer first", d: "A grade, key takeaways, and the evidence behind each." },
];
const WHO = [
  { icon: Briefcase, t: "Hedge funds and long-only boutiques", d: "Run your governance veto check on every name before it reaches the investment committee." },
  { icon: User, t: "Family office investment teams", d: "Analyst-grade governance research without hiring the analyst." },
  { icon: Landmark, t: "Small VC and PE funds", d: "Ownership chains and red flags in private companies and data rooms before you invest." },
];
const SEE = [
  { icon: Gauge, t: "Grades and key takeaways", d: "Biggest risk, biggest strength and the evidence.", to: "/report/TSLA" },
  { icon: Network, t: "Relationship map", d: "Board interlocks, family ties and related-party conflicts.", to: "/map" },
  { icon: Building2, t: "Private companies", d: "Ownership chains, filing discipline and founder dependency.", to: "/private" },
  { icon: SlidersHorizontal, t: "Your own lens", d: "Set the rules your fund invests by.", to: "/policy" },
];

function Home() {
  const [q, setQ] = useState("");
  const [miss, setMiss] = useState(false);
  const nav = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const { data: sourceReports = reportList() } = useQuery(allReportsQuery);
  const reports = usePolicyReports(sourceReports);
  const { active } = useHousePolicy();
  const search = useServerFn(searchPublicCompanies);
  const [hits, setHits] = useState<SearchHit[]>([]);
  useEffect(() => {
    const term = q.trim();
    if (!term) { setHits([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      search({ data: { query: term } }).then((h) => live && setHits(h)).catch(() => live && setHits([]));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, search]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const exact = hits.find((h) => h.ticker === q.trim().toUpperCase()) ?? (hits.length === 1 ? hits[0] : undefined);
    if (exact) { void nav({ to: "/report/$ticker", params: { ticker: exact.id } }); return; }
    const t = q.trim().toUpperCase();
    if (TICKER_RE.test(t)) nav({ to: "/report/$ticker", params: { ticker: t } });
    else setMiss(true);
  };
  const focusSearch = () => {
    const el = searchRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus({ preventScroll: true });
  };
  return (
    <Shell dark>
      <section className="hero-glow relative isolate overflow-hidden text-navy-foreground">
        <HeroScene />
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <Link to="/about" hash="backtest" className="animate-fade-up mb-4 inline-flex items-center gap-1.5 rounded-full border border-navy-foreground/15 px-3 py-1 text-xs text-navy-foreground/80 transition hover:border-navy-foreground/35 hover:text-navy-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" />Backtest: WeWork, Luckin and Nikola scored lowest of their peers before the news<ArrowRight className="h-3 w-3" />
          </Link>
          <h1 className="animate-fade-up max-w-3xl text-4xl font-semibold tracking-tight sm:text-6xl">Institutional-grade governance research, for small-medium asset managers.</h1>
          <p className="animate-fade-up mt-6 max-w-2xl text-base text-navy-foreground/75 sm:text-lg">The same depth of analysis big funds pay stewardship teams for — in minutes, with every finding linked to the exact quote in the filing.</p>
          <form onSubmit={submit} className="animate-fade-up mt-8 max-w-lg">
            <div className="flex gap-2 rounded-xl bg-navy-foreground/10 p-1.5 ring-1 ring-navy-foreground/15 focus-within:ring-brand">
              <div className="flex flex-1 items-center gap-2 pl-3">
                <Search className="h-4 w-4 text-navy-foreground/60" />
                <input ref={searchRef} value={q} onChange={(e) => { setQ(e.target.value); setMiss(false); }} placeholder="Search any listed company or UK private company" aria-label="Search any listed company or UK private company" autoComplete="off"
                  className="w-full bg-transparent py-2 placeholder:normal-case placeholder:text-navy-foreground/50 focus:outline-none" />
              </div>
              <button className="rounded-lg bg-brand px-4 text-sm font-medium text-on-grade transition hover:opacity-90">Analyse</button>
            </div>
            {hits.length > 0 && (
              <ul role="listbox" aria-label="Matching companies" className="mt-2 overflow-hidden rounded-xl bg-card text-foreground shadow-elevated ring-1 ring-border">
                {hits.map((h) => (
                  <li key={h.id}>
                    <Link to="/report/$ticker" params={{ ticker: h.id }} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-muted">
                      <span className="min-w-0 truncate"><span className="font-semibold">{h.ticker}</span> <span className="text-muted-foreground">{h.name}</span></span>
                      <span className="shrink-0 text-xs text-muted-foreground">{h.source}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {miss && <p role="status" className="mt-2 text-sm text-grade-c">No match yet. Try a ticker like AAPL, a company name, or a UK company number.</p>}
          </form>
          <div aria-label="Example reports" className="mt-4 flex max-w-2xl flex-wrap items-center gap-2 text-xs text-navy-foreground/85">
            <span>Try:</span>
            {[["TSLA", "Tesla"], ["AAPL", "Apple"], ["MNSO", "MINISO"], ["PS", "Pershing Square"]].filter(([ticker]) => sourceReports.some(r => r.meta.ticker === ticker)).map(([ticker, name]) => ticker && <Link key={ticker} to="/report/$ticker" params={{ ticker }} className="rounded-full border border-navy-foreground/25 px-3 py-1.5 hover:bg-navy-foreground/10">{name}</Link>)}
            <Link to="/private/uk/$companyNumber" params={{ companyNumber: "12711328" }} className="rounded-full border border-navy-foreground/25 px-3 py-1.5 hover:bg-navy-foreground/10">Gymshark (private)</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:px-6">
        <section id="reports" className="scroll-mt-20">
          <h2 className="text-2xl font-semibold tracking-tight">Analysed companies</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {reports.map((r, i) => (
              <Link key={r.meta.ticker} to="/report/$ticker" params={{ ticker: r.meta.ticker }} style={{ animationDelay: `${i * 80}ms` }}
                className="animate-fade-up group rounded-2xl border bg-card p-6 shadow-soft transition hover:-translate-y-0.5 hover:shadow-elevated">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold tracking-wider text-muted-foreground">{r.meta.ticker}</div>
                    <div className="mt-1 text-lg font-semibold">{r.meta.company}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{r.meta.form} filed {formatDate(r.meta.filing_date)}</div>
                  </div>
                  <GradeBadge grade={r.score.grade} coverage={r.score.coverage} />
                </div>
                <div className="mt-6 flex items-center justify-between">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="text-3xl font-semibold tabular-nums">{r.score.coverage?.assessed === 0 ? '—' : r.score.overall}<span className="text-base text-muted-foreground">/100</span></span>
                    {highCount(r) > 0
                      ? <span className="rounded-full bg-bad/10 px-2.5 py-1 text-xs font-medium text-bad">{highCount(r)} high-risk finding{highCount(r) === 1 ? "" : "s"}</span>
                      : <span className="rounded-full bg-good/10 px-2.5 py-1 text-xs font-medium text-good">No high-risk findings</span>}
                    {severeConflicts(r.flags).length > 0 && <span className="inline-flex items-center gap-1 rounded-full border border-bad/40 px-2.5 py-1 text-xs font-medium text-bad"><AlertTriangle className="h-3 w-3" aria-hidden />Severe conflict</span>}
                  </div>
                  <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-foreground" />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">Grade through the <LensChip policy={active} /> lens</p>
                <p className="mt-1 text-xs text-muted-foreground">{(() => { const p = sectorPercentile({ overall: r.score.overall, sector: asSector(r.meta.sector) }, reports.map((report) => ({ overall: report.score.overall, sector: asSector(report.meta.sector) }))); return <>Percentile {p.rank} {p.label.startsWith("within") ? "in its sector" : `of ${reports.length} analysed companies`}</>; })()}</p>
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
          <h2 className="text-2xl font-semibold tracking-tight">Who it's for</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {WHO.map((w) => (
              <div key={w.t} className="rounded-2xl bg-navy-foreground/5 p-5 ring-1 ring-navy-foreground/10"><w.icon className="h-6 w-6 text-brand" /><h3 className="mt-3 font-semibold">{w.t}</h3><p className="mt-1 text-sm text-navy-foreground/70">{w.d}</p></div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight">What you can see</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SEE.map((s) => (
              <Link key={s.t} to={s.to} className="group rounded-2xl border bg-card p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-elevated">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand"><s.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-semibold">{s.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
              </Link>
            ))}
          </div>
          <p className="mt-8 text-sm text-muted-foreground">Transparent by design: published rules, verified quotes, no black box. Not investment advice.</p>
        </section>

        <section id="pricing" className="scroll-mt-20">
          <h2 className="text-2xl font-semibold tracking-tight">Pricing</h2>
          <p className="mt-1 text-sm text-muted-foreground">One analyst costs $120k–$220k a year. ProxyLens does the first pass on every holding for a fraction of that.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1.3fr]">
            <div className="rounded-2xl border bg-card p-6">
              <h3 className="font-semibold">Free</h3>
              <p className="mt-2 text-3xl font-semibold tabular-nums">$0</p>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li>Every cached public report</li><li>Balanced lens</li><li>Companies House scans</li>
              </ul>
              <button type="button" onClick={focusSearch} className="mt-6 w-full rounded-lg border px-4 py-2 text-sm font-medium transition hover:bg-muted active:translate-y-px">Analyse a company</button>
            </div>
            <div className="rounded-2xl border-2 border-brand bg-card p-6">
              <div className="flex items-baseline justify-between gap-3"><h3 className="font-semibold">Pro</h3><span className="text-xs text-muted-foreground">for funds and family offices</span></div>
              <p className="mt-2 text-3xl font-semibold tabular-nums">$500<span className="text-base font-normal text-muted-foreground"> / month</span></p>
              <ul className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                <li>Your own governance policy</li><li>New analyses on demand</li><li>Relationship map</li><li>PDF reports</li><li>IPO and 20-F coverage</li><li>Private-company document checks</li>
              </ul>
              {CONTACT_EMAIL
                ? <a href={`mailto:${CONTACT_EMAIL}?subject=ProxyLens%20pilot`} className="mt-6 inline-flex w-full justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-on-grade transition hover:opacity-90 active:translate-y-px">Request a free 30-day pilot</a>
                : <Link to="/methodology" className="mt-6 inline-flex w-full justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-on-grade transition hover:opacity-90 active:translate-y-px">Build your own policy</Link>}
            </div>
          </div>
        </section>

        <section className="rounded-3xl bg-navy p-8 text-center text-navy-foreground sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight">See it on a company you own</h2>
          <button onClick={focusSearch} className="mt-6 rounded-xl bg-brand px-6 py-3 text-sm font-medium text-on-grade transition hover:opacity-90">Analyse a company in two minutes</button>
        </section>
      </div>
    </Shell>
  );
}
