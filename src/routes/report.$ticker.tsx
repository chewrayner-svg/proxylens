import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Check, RotateCcw } from "lucide-react";
import { needsFactsUpgrade } from "@/lib/house-policy/facts";
import { upgradePublicFacts, backfillSector } from "@/lib/house-policy.functions";
import { startAnalysis } from "@/lib/analyze.functions";
import { UploadAnnualReport } from "@/components/pl/UploadAnnualReport";
import { searchPublicCompanies, type SearchHit } from "@/lib/public-sources.functions";
import { buildNetwork } from "@/lib/network.functions";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { GlossaryContent } from "@/components/pl/Glossary";
import { glossaryScopes } from "@/lib/glossary";
import { PrintDetails } from "@/components/pl/ReportUX";
import { Fold, ReportRail, goTo, useReportFolds, type RailItem } from "@/components/pl/ReportLayout";
import { severeConflicts, takeawayFindings } from "@/lib/report-ux";
import { LensBand } from "@/components/pl/Lens";
import { quoteLink } from "@/lib/filing-view";
import { analysisState } from "@/lib/analysis-state";
import { ExternalLink, CheckCircle2, AlertTriangle, ChevronRight } from "lucide-react";
import { Shell, GradeBadge, Section } from "@/components/pl/Shell";
import { Methodology } from "@/components/pl/Methodology";
import { getReport, formatDate, formatPay, scoreTone, reportRowQuery, allReportsQuery } from "@/lib/reports";
import { useHousePolicy, usePolicyReports } from "@/lib/house-policy/context";
import { evaluateReport, type PolicyReport } from "@/lib/house-policy/evaluate";
import { DEFAULT_POLICY } from "@/lib/house-policy/policy";
import { asSector, sectorPercentile, SECTOR_LABELS } from "@/lib/engine/sector";
import type { Flag, Guidance, Report, Severity } from "@/lib/report-types";
import { QuoteTranslation, QuoteTranslations } from "@/components/pl/QuoteTranslation";
import { FollowThread } from "@/components/pl/FollowThread";
import { AccountingFold } from "@/components/pl/AccountingChecks";
import { PublicChatter } from "@/components/PublicChatter";
import { DigDeeperButton, DigDeeperProvider } from "@/components/pl/DigDeeper";
import { EvidenceProvider, ShowInFilingButton, useEvidence } from "@/components/pl/EvidencePanel";
import { OwnershipMap, ownershipQuery } from "@/components/pl/OwnershipMap";

export const Route = createFileRoute("/report/$ticker")({
  loader: ({ params }) => {
    const t = params.ticker.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(t)) throw notFound();
    return { ticker: t };
  },
  head: ({ loaderData }) => {
    const r = loaderData ? getReport(loaderData.ticker) : undefined;
    if (!r) {
      const t = loaderData
        ? `${loaderData.ticker} governance analysis — ProxyLens`
        : "Report unavailable — ProxyLens";
      return {
        meta: [
          { title: t },
          { name: "description", content: "Independent, citation-verified governance research." },
          { property: "og:title", content: t },
          {
            property: "og:description",
            content: "Independent, citation-verified governance research.",
          },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary_large_image" },
        ],
      };
    }
    const scored = evaluateReport(r, DEFAULT_POLICY);
    const t = `${r.meta.company} (${r.meta.ticker}) governance report — Grade ${scored.score.grade} · ProxyLens`;
    const d = `Score ${scored.score.overall}/100. Balanced lens. Verified governance findings from the ${r.meta.form} filed ${formatDate(r.meta.filing_date)}.`;
    return {
      meta: [
        { title: t },
        { name: "description", content: d },
        { property: "og:title", content: t },
        { property: "og:description", content: d },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  notFoundComponent: () => (
    <Shell>
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">That doesn't look like a ticker</h1>
        <p className="mt-2 text-muted-foreground">Enter a US stock ticker such as AAPL or MSFT.</p>
        <Link to="/" className="mt-6 inline-block text-brand">
          Back to reports
        </Link>
      </div>
    </Shell>
  ),
  component: ReportPage,
});

const toneText = { good: "text-good", warn: "text-warn", bad: "text-bad" } as const;
const toneBg = { good: "bg-good", warn: "bg-warn", bad: "bg-bad" } as const;
const depTone = { high: "bad", medium: "warn", low: "good" } as const;
const sevStyle: Record<Severity, { border: string; pill: string; label: string }> = {
  high: { border: "border-l-bad", pill: "bg-bad/10 text-bad", label: "High risk" },
  medium: { border: "border-l-warn", pill: "bg-warn/15 text-grade-d", label: "Medium" },
  low: { border: "border-l-brand", pill: "bg-brand/10 text-brand", label: "Low" },
  positive: { border: "border-l-good", pill: "bg-good/10 text-good", label: "Strength" },
};
const guideStyle: Record<Guidance, string> = {
  For: "bg-good/10 text-good",
  Against: "bg-bad/10 text-bad",
  "Case by case": "bg-warn/15 text-grade-d",
};

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`rounded-2xl border bg-card p-5 shadow-soft sm:p-6 ${className}`}>{children}</div>
);

function Quote({ text }: { text: string }) {
  return (
    <blockquote className="border-l-2 border-brand/40 bg-muted/50 py-2 pl-4 pr-3 text-sm italic text-foreground/80">
      “{text}”
      <QuoteTranslation text={text} />
    </blockquote>
  );
}
function Verified({ ok, page, url }: { ok: boolean; page: number; url: string }) {
  return ok ? (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-medium text-good hover:underline"
    >
      <CheckCircle2 className="h-3.5 w-3.5" />
      Quote verified in filing · page {page}
    </a>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-grade-d">
      <AlertTriangle className="h-3.5 w-3.5" />
      Quote not found verbatim · check page {page}
    </span>
  );
}

function ReportPage() {
  const { ticker } = Route.useLoaderData();
  const fallback = getReport(ticker);
  const qc = useQueryClient();
  const row = useQuery(reportRowQuery(ticker));
  const run = useServerFn(startAnalysis);
  const buildMap = useServerFn(buildNetwork);
  const [starting, setStarting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const started = useRef(false);
  const kick = () => {
    if (starting) return;
    started.current = true;
    setStarting(true);
    setRequestError(null);
    run({ data: { ticker } })
      .then(async (result) => {
        if (result.status === "error") setRequestError(result.message);
        if (result.status === "done") {
          // Short, checkpointed invocations keep map extraction separate from report success.
          for (let i = 0; i < 40; i++) {
            const network = await buildMap({ data: { ticker } }).catch(() => null);
            if (!network || network.status !== "partial") break;
          }
        }
      })
      .catch((error: unknown) =>
        setRequestError(
          error instanceof Error ? error.message : "Unable to start analysis. Please try again.",
        ),
      )
      .finally(async () => {
        await qc.invalidateQueries({ queryKey: ["report-row", ticker] });
        setStarting(false);
      });
    setTimeout(() => qc.invalidateQueries({ queryKey: ["report-row", ticker] }), 1200);
  };
  const needsStart = !fallback && row.isSuccess && row.data === null;
  useEffect(() => {
    if (needsStart && !started.current) kick();
  }, [needsStart]);

  const report = row.data?.status === "done" && row.data.report ? row.data.report : fallback;
  if (report) return <ReportView r={report} />;
  if (requestError)
    return (
      <Shell>
        <AnalysisError ticker={ticker} message={requestError} onRetry={kick} />
      </Shell>
    );
  if (row.isError)
    return (
      <Shell>
        <AnalysisError
          ticker={ticker}
          message="Unable to read analysis progress. Please try again."
          onRetry={() => {
            void row.refetch();
          }}
        />
      </Shell>
    );
  if (starting)
    return (
      <Shell>
        <AnalysisProgress
          ticker={ticker}
          message={
            row.data?.status === "running"
              ? (row.data.message ?? "Starting analysis...")
              : "Starting a fresh analysis..."
          }
        />
      </Shell>
    );
  if (row.data?.status === "error")
    return (
      <Shell>
        <AnalysisError ticker={ticker} message={row.data.message} onRetry={kick} />
      </Shell>
    );
  if (row.data?.status === "running" && analysisState(row.data) === "restart")
    return (
      <Shell>
        <AnalysisError
          ticker={ticker}
          message="The previous run stopped before completing. You can start a fresh analysis."
          onRetry={kick}
        />
      </Shell>
    );
  return (
    <Shell>
      <AnalysisProgress ticker={ticker} message={row.data?.message ?? "Starting analysis..."} />
    </Shell>
  );
}

const STEPS = [
  "Finding the filing on SEC EDGAR",
  "Reading the proxy statement",
  "Verifying citations",
  "Scoring",
];
function stepOf(msg: string) {
  const m = msg.toLowerCase();
  if (m.startsWith("scoring")) return 3;
  if (m.includes("verifying")) return 2;
  if (m.includes("reading") || m.includes("writing assessment")) return 1;
  return 0;
}

function AnalysisProgress({ ticker, message }: { ticker: string; message: string }) {
  const cur = stepOf(message);
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:py-24">
      <Card className="animate-fade-up">
        <div className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-brand" />
          <h1 className="text-xl font-semibold">Analysing {ticker}</h1>
        </div>
        <ol className="mt-6 space-y-4">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${i < cur ? "bg-good text-on-grade" : i === cur ? "bg-brand/15 text-brand ring-2 ring-brand/40" : "bg-muted text-muted-foreground"}`}
              >
                {i < cur ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={i <= cur ? "font-medium" : "text-muted-foreground"}>{s}</span>
            </li>
          ))}
        </ol>
        <p
          role="status"
          aria-live="polite"
          className="mt-6 rounded-lg bg-muted/60 px-4 py-3 text-sm text-foreground/80"
        >
          {message}
        </p>
        <p className="mt-4 text-xs text-muted-foreground">
          First-time analysis takes 2–4 minutes; after that it's instant for everyone.
        </p>
      </Card>
    </div>
  );
}

function UkMatches({ query }: { query: string }) {
  const search = useServerFn(searchPublicCompanies);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  useEffect(() => { search({ data: { query } }).then((h) => setHits(h.filter((x) => x.id.startsWith("GB")))).catch(() => setHits([])); }, [query]);
  if (!hits) return <p className="mt-4 text-sm text-muted-foreground">Searching Companies House for UK plcs…</p>;
  if (!hits.length) return <p className="mt-4 text-sm text-muted-foreground">No matching UK plc at Companies House.</p>;
  return (
    <div className="mt-4">
      <p className="text-sm font-medium">UK plcs at Companies House</p>
      <ul className="mt-2 divide-y rounded-lg border">{hits.map((h) => <li key={h.id}><Link to="/report/$ticker" params={{ ticker: h.id }} className="flex justify-between gap-3 px-3 py-2 text-sm hover:bg-muted"><span>{h.name}</span><span className="text-xs text-muted-foreground">{h.source}</span></Link></li>)}</ul>
    </div>
  );
}

function AnalysisError({
  ticker,
  message,
  onRetry,
}: {
  ticker: string;
  message: string | null;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:py-24">
      <Card className="border-bad/30">
        <div className="flex items-center gap-2 text-bad">
          <AlertTriangle className="h-5 w-5" />
          <h1 className="text-xl font-semibold">We couldn't analyse {ticker}</h1>
        </div>
        <p className="mt-3 text-sm text-foreground/80">{message ?? "Something went wrong."}</p>
        {message?.startsWith("Unknown ticker") && <UkMatches query={ticker} />}
        <UploadAnnualReport />
        <div className="mt-6 flex gap-3">
          <Button onClick={onRetry}>
            <RotateCcw className="h-4 w-4" />
            Try again
          </Button>
          <Link
            to="/"
            className="inline-flex items-center rounded-lg border px-4 py-2 text-sm hover:bg-muted"
          >
            Back to reports
          </Link>
        </div>
      </Card>
    </div>
  );
}

function ReportView({ r: source }: { r: Report }) {
  const { active } = useHousePolicy();
  const upgrade = useServerFn(upgradePublicFacts);
  const backfill = useServerFn(backfillSector);
  const qc = useQueryClient();
  const attempted = useRef<string | null>(null);
  const [factError, setFactError] = useState<string | null>(null);
  useEffect(() => {
    if (attempted.current === source.meta.ticker) return;
    if (!source.meta.sector && source.meta.url?.startsWith("https://www.sec.gov/")) {
      attempted.current = source.meta.ticker;
      void backfill({ data: { ticker: source.meta.ticker } }).then((res) => { if (res.status === "done") { attempted.current = null; void qc.invalidateQueries({ queryKey: ["report-row", source.meta.ticker] }); void qc.invalidateQueries({ queryKey: ["reports-done"] }); } }).catch(() => {});
      return;
    }
    if (source.meta.form !== "DEF 14A" || !needsFactsUpgrade(source.facts_meta, source.meta.sector)) return;
    // A fresh analysis is still adding facts; polling picks them up without a second extraction.
    if (source.facts_pending_at && Date.now() - Date.parse(source.facts_pending_at) < 600000) return;
    attempted.current = source.meta.ticker;
    void upgrade({ data: { ticker: source.meta.ticker } }).then(result => {
      if (result.status === "running") setFactError("Fact extraction is already running. Refresh shortly.");
      else { void qc.invalidateQueries({ queryKey: ["report-row", source.meta.ticker] }); void qc.invalidateQueries({ queryKey: ["reports-done"] }); }
    }).catch((e: unknown) => setFactError(e instanceof Error ? e.message : "Fact extraction could not complete."));
  }, [source.facts_meta?.version, source.meta.ticker, source.meta.sector, source.facts_pending_at]);
  // Memoised so the evidence panel keeps its place while other data loads.
  const r = useMemo(() => evaluateReport(source, active), [source, active]);
  const baseline = evaluateReport(source, DEFAULT_POLICY);
  const takeaways = takeawayFindings(r.flags);
  const { data: cohort } = useQuery(allReportsQuery);
  const scoredCohort = usePolicyReports(cohort ?? []);
  const ranks = cohort ? [...scoredCohort.filter((item) => item.meta.ticker !== r.meta.ticker), r] : null;
  useReportFolds();
  const pct = ranks ? sectorPercentile({ overall: r.score.overall, sector: asSector(r.meta.sector) }, ranks.map((item) => ({ overall: item.score.overall, sector: asSector(item.meta.sector) }))) : null;
  const top = topFlags(r.flags);
  const ownership = useQuery(ownershipQuery(source.meta.ticker));
  const count = (sev: Severity) => r.flags.filter((f) => f.severity === sev).length;
  const findingsMeta = [count("high") && `${count("high")} high`, count("medium") && `${count("medium")} medium`, count("low") && `${count("low")} low`, count("positive") && `${count("positive")} ${count("positive") === 1 ? "strength" : "strengths"}`].filter(Boolean).join(" · ");
  const rail: RailItem[] = [
    { id: "summary", label: "Verdict" },
    ...(ownership.data ? [{ id: "ownership", label: "Ownership" }] : []),
    { id: "red-flags", label: "Red flags" },
    { id: "scores", label: "Scores by area" },
    { id: "full-analysis", label: "Full analysis" },
    { id: "findings", label: `All ${r.flags.length} findings`, sub: true },
    ...(r.board.directors.length ? [{ id: "board", label: "Board", sub: true }] : []),
    { id: "follow-thread-fold", label: "Agent trace", sub: true },
    ...(hasSecAccounting(r.meta) ? [{ id: "accounting", label: "Accounting checks", sub: true }] : []),
    { id: "methodology", label: "Lens and method", sub: true },
  ];
  return (
    <QuoteTranslations report={source} reference={{ source: "public", id: source.meta.ticker }}>
    <DigDeeperProvider key={source.meta.ticker + source.meta.url} ticker={source.meta.ticker} reportUrl={source.meta.url}>
    <EvidenceProvider meta={r.meta} flags={r.flags}>
    <Shell>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-14">
        <ReportRail items={rail} ticker={r.meta.ticker} />
        <div className="min-w-0 max-w-3xl space-y-14">
          <Verdict
            r={r}
            baselineGrade={baseline.score.grade}
            lensName={active.id !== "default" ? active.name : null}
            risk={takeaways.risk ? { title: takeaways.risk.title, id: `finding-${r.flags.indexOf(takeaways.risk)}` } : null}
            strength={takeaways.strength ? { title: takeaways.strength.title, id: `finding-${r.flags.indexOf(takeaways.strength)}` } : null}
            conflicts={severeConflicts(r.flags).map((f) => ({ title: f.title, id: `finding-${r.flags.indexOf(f)}` }))}
            percentile={pct ? { rank: String(pct.rank), label: pct.label } : null}
            pending={!r.facts_ready ? (factError ?? "Extracting verified facts once; saved default scores are shown until complete.") : null}
          />

          {(ownership.data || ownership.isPending) && <section id="ownership" className="report-section print-hidden">
            <h2 className="text-lg font-semibold tracking-tight">Who controls {r.meta.company}?</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">Shareholders, board and outside ties. Pick a name to see how it connects.</p>
            {ownership.data
              ? <OwnershipMap map={ownership.data} company={r.meta.company} grade={r.score.grade} />
              : <div role="status" aria-label="Loading ownership map" className="h-[560px] animate-pulse rounded-2xl border bg-muted/40" />}
          </section>}

          <section id="red-flags" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Top red flags</h2>
            <p className="mt-1 text-sm text-muted-foreground">{top.length ? "The most serious findings. Open one to see the quote in the filing." : "No high or medium risk findings in this filing."}</p>
            {top.length > 0 && <div className="mt-4 border-t">{top.map((f) => <FlagRow key={f.title} x={f} url={r.meta.url} />)}</div>}
            <button type="button" onClick={() => goTo("findings")} className="print-hidden mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              See all {r.flags.length} findings<ChevronRight className="h-4 w-4" />
            </button>
          </section>

          <section id="scores" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Scores by area</h2>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Out of 100. The percentage is how much each area counts towards the grade under your lens.</p>
            <Bars r={r} />
          </section>

          <section id="full-analysis" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Full analysis</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">Everything behind the verdict, folded away until you need it.</p>
            <div>
              <Fold id="findings" title="All findings" meta={findingsMeta}>
                <div className="border-t">{r.flags.map((x, i) => <FlagRow key={x.title + i} id={`finding-${i}`} x={x} url={r.meta.url} />)}</div>
              </Fold>
              <Fold id="key-person" title="Key-person risk" meta={`${cap(r.key_person.dependency_level)} · ${r.key_person.person}`}>
                <KeyPerson r={r} />
              </Fold>
              {r.outcomes && <Fold id="outcomes" title="Outcomes and board effectiveness" meta={r.outcomes.tsr ? `TSR $${r.outcomes.tsr.company_tsr} vs peers $${r.outcomes.tsr.peer_group_tsr}` : undefined}>
                <OutcomesView r={r} bare />
              </Fold>}
              {r.board.directors.length > 0 && <Fold id="board" title="Board of directors" meta={`${r.score.directors_total} directors · ${r.score.directors_independent} independent`}>
                <Board r={r} />
              </Fold>}
              <Fold id="follow-thread-fold" title="Agent trace" meta="Evidence from other filings">
                <FollowThread ticker={r.meta.ticker} flags={r.flags} />
              </Fold>
              {hasSecAccounting(r.meta) && <AccountingFold key={r.meta.ticker} ticker={r.meta.ticker} />}
              <Fold id="public-chatter" title="Public chatter" meta="Snapshot · not graded">
                <PublicChatter ticker={r.meta.ticker} />
              </Fold>
              <Fold id="methodology" title="Lens and methodology" meta="Published rules">
                <div className="space-y-6">
                  <LensBand source={source} baselineGrade={baseline.score.grade} grade={r.score.grade} changes={r.policy_changes} factsReady={r.facts_ready} />
                  <Methodology report={r} />
                </div>
              </Fold>
            </div>
          </section>
          <PrintDetails source={`${r.meta.form} · ${r.meta.url}`} date={r.meta.filing_date} />
        </div>
      </div>
    </Shell>
    </EvidenceProvider>
    </DigDeeperProvider>
    </QuoteTranslations>
  );
}

/** Uploads and Companies House reports have no SEC accounting data to check. */
const hasSecAccounting = (meta: Report["meta"]) => meta.url.startsWith("https://www.sec.gov/") && !/^(X-|GB\d)/.test(meta.ticker);

function OutcomesView({ r, bare = false }: { r: Report; bare?: boolean }) {
  const outcomes = r.outcomes;
  if (!outcomes) return null;
  const tsr = outcomes.tsr;
  const pay = outcomes.say_on_pay;
  const body = (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="font-semibold"><GlossaryContent>Cumulative TSR per $100</GlossaryContent></h3>
          {tsr ? <>
            <p className="text-sm text-muted-foreground">{tsr.period_years} years ending {tsr.end_year} · {tsr.peer_group}</p>
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs text-muted-foreground">Company</dt><dd className="text-2xl font-semibold tabular-nums">${tsr.company_tsr}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Peer group</dt><dd className="text-2xl font-semibold tabular-nums">${tsr.peer_group_tsr}</dd></div>
            </dl>
            <Quote text={tsr.evidence_quote} />
            <Verified ok={tsr.verified === true} page={tsr.page} url={r.meta.url} />
          </> : <p className="text-sm text-muted-foreground">Comparable Pay versus Performance TSR not disclosed or not found.</p>}
        </Card>
        <Card className="space-y-3">
          <h3 className="font-semibold"><GlossaryContent>Last say-on-pay support</GlossaryContent></h3>
          {pay ? <>
            <p className="text-2xl font-semibold tabular-nums">{pay.support_pct}% <span className="text-sm font-normal text-muted-foreground">· {pay.year}</span></p>
            <Quote text={pay.evidence_quote} />
            <Verified ok={pay.verified === true} page={pay.page} url={r.meta.url} />
          </> : <p className="text-sm text-muted-foreground">Last say-on-pay support not disclosed or not found.</p>}
        </Card>
      </div>
      {outcomes.activism.map((item, index) => <div key={index} className="mt-4 space-y-3 border-t pt-4"><p className="text-sm">{item.description}</p><Quote text={item.evidence_quote} /><Verified ok={item.verified === true} page={item.page} url={r.meta.url} /></div>)}
    </>
  );
  return bare ? body : <Section title="Outcomes & board effectiveness">{body}</Section>;
}

const GRADE_TILE: Record<string, string> = {
  A: "bg-grade-a text-on-grade", B: "bg-grade-b text-on-grade-dark", C: "bg-grade-c text-on-grade-dark",
  D: "bg-grade-d text-on-grade", E: "bg-grade-e text-on-grade",
};
const cap = (v: string) => `${v[0]?.toUpperCase() ?? ""}${v.slice(1)}`;

function Verdict({ r, baselineGrade, lensName, risk, strength, conflicts, percentile, pending }: {
  r: PolicyReport; baselineGrade: string; lensName: string | null;
  risk: { title: string; id: string } | null; strength: { title: string; id: string } | null;
  conflicts: { title: string; id: string }[];
  percentile: { rank: string; label: string } | null; pending: string | null;
}) {
  const [more, setMore] = useState(false);
  const kp = r.key_person.dependency_level;
  const cov = r.score.coverage;
  const assessed = !cov || cov.assessed > 0;
  const facts = [
    { l: "Board independence", v: `${r.score.board_independence_pct}%`, s: `${r.score.directors_independent} of ${r.score.directors_total} directors` },
    { l: "CEO is also chair", v: r.board.ceo_is_chair ? "Yes" : "No", s: r.board.has_lead_independent_director ? "Lead independent director" : "No lead independent director" },
    { l: "Quotes verified", v: `${r.meta.citations_verified}/${r.meta.citations_total}`, s: "Matched in filing" },
    { l: "Percentile rank", v: percentile?.rank ?? "—", s: percentile?.label ?? "Across analysed companies" },
  ];
  const scopes = glossaryScopes([r.meta.form, r.company_summary]);
  const tile = (label: string, dot: string, body: ReactNode, id?: string) => {
    const inner = <><span className="flex items-center gap-2 text-xs text-muted-foreground"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{label}</span><span className="mt-1.5 block text-sm font-medium leading-snug">{body}</span></>;
    return id
      ? <button type="button" onClick={() => goTo(id)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-foreground/20 active:translate-y-px">{inner}</button>
      : <div className="rounded-xl border bg-card p-4">{inner}</div>;
  };
  return (
    <section id="summary" className="report-section">
      <div className="flex gap-5">
        <div className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl sm:h-24 sm:w-24 ${assessed ? GRADE_TILE[r.score.grade] ?? "bg-muted" : "bg-muted"}`}>
          <span className="text-4xl font-semibold leading-none sm:text-5xl">{assessed ? r.score.grade : "—"}</span>
          {assessed && <span className="mt-1 text-xs font-medium opacity-90">{r.score.overall} / 100</span>}
        </div>
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-baseline gap-x-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            {r.meta.company}<span className="rounded-md border px-1.5 py-0.5 text-xs font-medium text-muted-foreground">{r.meta.ticker}</span>
          </h1>
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span><GlossaryContent {...(scopes[0] ? { seen: scopes[0] } : {})}>{r.meta.form}</GlossaryContent> filed {formatDate(r.meta.filing_date)} · {r.meta.pages} pages</span>
            {cov && <span>Coverage {cov.assessed} of {cov.total} areas{cov.provisional ? " · provisional" : ""}</span>}
            <Link to="/methodology" hash="sector-profiles" className="hover:text-foreground">{SECTOR_LABELS[asSector(r.meta.sector)]} profile</Link>
            {r.meta.url && <a href={r.meta.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
              {r.meta.source_type === "uk-annual-report" ? "Companies House" : "Source filing"}<ExternalLink className="h-3 w-3" />
            </a>}
          </p>
          {lensName && r.facts_ready && <p className="mt-2 text-sm">Through the <strong className="font-medium">{lensName}</strong> lens: {baselineGrade === r.score.grade ? `grade ${r.score.grade}, same as Balanced.` : `grade ${baselineGrade} → ${r.score.grade}.`} <button type="button" onClick={() => goTo("methodology")} className="text-brand hover:underline">What's different</button></p>}
        </div>
      </div>
      {conflicts.length > 0 && (
        <div role="note" aria-label="Severe conflict alert" className="mt-4 rounded-lg border border-bad/40 bg-bad/5 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-bad"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{conflicts.length === 1 ? "Severe conflict of interest" : `${conflicts.length} severe conflicts of interest`}</p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {conflicts.map((c) => <li key={c.id}><button type="button" onClick={() => goTo(c.id)} className="text-left font-medium underline-offset-4 hover:underline">{c.title}</button></li>)}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">Shown separately because the grade averages every area, so one severe conflict barely moves it.</p>
        </div>
      )}
      {r.meta.source_label && <p className="mt-4 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm text-foreground/85">{r.meta.source_label}</p>}
      {r.meta.source_type === "limited" && (
        <div className="mt-4 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
          <span className="mr-2 rounded-full bg-warn/20 px-2 py-0.5 text-xs font-semibold">Lower confidence</span>
          Board and pay details are not available from these filings. Upload the annual report below for a full analysis.
          <UploadAnnualReport />
        </div>
      )}
      <div className="mt-5 max-w-[65ch] text-[15px] leading-relaxed text-foreground/85">
        <p className={more ? "" : "line-clamp-3 print:line-clamp-none"}><GlossaryContent {...(scopes[1] ? { seen: scopes[1] } : {})}>{r.company_summary}</GlossaryContent></p>
        <button type="button" onClick={() => setMore(!more)} className="print-hidden mt-1 text-sm font-medium text-brand hover:underline">{more ? "Show less" : "Read full summary"}</button>
        {r.meta.incorporation && <p className="mt-2 text-sm text-muted-foreground">Incorporated in {r.meta.incorporation}.</p>}
      </div>
      {pending && <p className="mt-3 text-sm text-muted-foreground">{pending}</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {tile("Biggest risk", "bg-bad", risk?.title ?? "No risk finding identified", risk?.id)}
        {tile("Biggest strength", "bg-good", strength?.title ?? "No positive finding identified", strength?.id)}
        {tile("Key-person risk", kp === "high" ? "bg-bad" : kp === "medium" ? "bg-warn" : "bg-good", `${cap(kp)}: ${r.key_person.person}${r.key_person.succession_plan_disclosed ? "" : ", no named successor"}`, "key-person")}
      </div>
      <dl className="mt-4 grid grid-cols-2 border-y sm:grid-cols-4">
        {facts.map((f, i) => (
          <div key={f.l} className={`py-3 ${i % 2 ? "border-l pl-4" : ""} ${i > 1 ? "border-t sm:border-t-0" : ""} ${i === 2 ? "sm:border-l sm:pl-4" : ""}`}>
            <dt className="text-xs text-muted-foreground">{f.l}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{f.v}</dd>
            <dd className="text-xs text-muted-foreground">{f.s}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const SEV_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2, positive: 3 };
function topFlags(flags: Flag[]) {
  return flags.filter((f) => f.severity === "high" || f.severity === "medium").sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]).slice(0, 3);
}

function FlagRow({ x, url, id }: { x: Flag; url: string; id?: string }) {
  const s = sevStyle[x.severity];
  const evidence = useEvidence();
  // On wide screens one click both opens the finding and shows its quote in the filing beside it.
  const showEvidence = (e: MouseEvent<HTMLElement>) => {
    const row = e.currentTarget.parentElement;
    if (!evidence?.wide || (e.target as HTMLElement).closest("button")) return;
    if (row instanceof HTMLDetailsElement && !row.open) evidence.open(x, e.currentTarget);
  };
  return (
    <details id={id} className={`report-finding group/row border-b transition-colors ${evidence?.selected === x ? "bg-brand/5" : ""}`}>
      <summary onClick={showEvidence} className="grid cursor-pointer list-none grid-cols-[76px_minmax(0,1fr)] items-baseline gap-3 py-3.5 sm:grid-cols-[76px_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
        <span className={`rounded-md px-2 py-0.5 text-center text-[11px] font-medium ${s.pill}`}>{s.label}</span>
        <span className="min-w-0">
          <span className="font-medium transition-colors group-hover/row:text-brand"><GlossaryContent>{x.title}</GlossaryContent></span>
          <span className="mt-0.5 line-clamp-1 text-sm text-muted-foreground group-open/row:line-clamp-none">{x.explanation}</span>
        </span>
        <span className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted-foreground sm:inline-flex">
          {x.category} · p.{x.page}<ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-open/row:rotate-90" aria-hidden />
        </span>
      </summary>
      <div className="space-y-3 pb-5 sm:pl-[88px]">
        <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground/70">Policy:</span> <GlossaryContent>{x.policy_rule}</GlossaryContent></p>
        <Quote text={x.evidence_quote} />
        <div className="flex flex-wrap items-center gap-3"><Verified ok={x.verified} page={x.page} url={quoteLink(url, x.evidence_quote)} /><ShowInFilingButton flag={x} /><DigDeeperButton flag={x} /></div>
      </div>
    </details>
  );
}

function Bars({ r }: { r: Report }) {
  return (
    <ul className="space-y-4">
      {Object.entries(r.score.weights).filter(([, weight]) => weight > 0).map(([k], i) => {
        const v = r.score.by_category[k];
        const t = v === undefined ? undefined : scoreTone(v);
        return (
          <li key={k}>
            <div className="mb-1.5 flex justify-between text-sm">
              <span className={v === undefined ? 'font-medium text-muted-foreground' : 'font-medium'}>
                <GlossaryContent>{k}</GlossaryContent>{" "}
                <span className="font-normal text-muted-foreground">· {r.score.weights[k]}%</span>
              </span>
              <span className={`font-semibold tabular-nums ${t ? toneText[t] : 'text-muted-foreground'}`}>{v ?? 'Not assessed'}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              {t && v !== undefined && <div
                className={`animate-bar h-full rounded-full ${toneBg[t]}`}
                style={{ width: `${v}%`, animationDelay: `${i * 70}ms` }}
              />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function KeyPerson({ r }: { r: Report }) {
  const k = r.key_person;
  const t = depTone[k.dependency_level];
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${t === "bad" ? "bg-bad/10 text-bad" : t === "warn" ? "bg-warn/15 text-grade-d" : "bg-good/10 text-good"}`}
        >
          {k.dependency_level} dependency
        </span>
        <span className="font-semibold">{k.person}</span>
      </div>
      <p className="text-sm">
        Succession plan disclosed: <strong>{k.succession_plan_disclosed ? "Yes" : "No"}</strong>
      </p>
      <p className="text-sm leading-relaxed text-foreground/85"><GlossaryContent>{k.summary}</GlossaryContent></p>
      <Quote text={k.evidence_quote} />
      <Verified ok={k.verified} page={k.page} url={r.meta.url} />
    </Card>
  );
}


function Board({ r }: { r: Report }) {
  const scopes = glossaryScopes([...r.board.directors.flatMap(d => [d.role, d.note]), r.pay.summary]);
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-2xl border bg-card shadow-soft">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Independent</th>
              <th className="px-4 py-3">Tenure</th>
              <th className="px-4 py-3">Other boards</th>
              <th className="px-4 py-3">Note</th>
            </tr>
          </thead>
          <tbody>
            {r.board.directors.map((d, i) => (
              <tr key={d.name} className="border-t align-top">
                <td className="whitespace-nowrap px-4 py-3 font-medium">{d.name}</td>
                <td className="px-4 py-3 text-foreground/80"><GlossaryContent {...(scopes[i * 2] ? { seen: scopes[i * 2] } : {})}>{d.role}</GlossaryContent></td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${d.independent ? "bg-good/10 text-good" : "bg-muted text-muted-foreground"}`}
                  >
                    {d.independent ? "Yes" : "No"}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">{d.tenure_years} yrs</td>
                <td className="px-4 py-3 tabular-nums">{d.other_public_boards}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground"><GlossaryContent {...(scopes[i * 2 + 1] ? { seen: scopes[i * 2 + 1] } : {})}>{d.note}</GlossaryContent></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Card>
        <p className="text-sm">
          <span className="text-muted-foreground">CEO pay ({r.pay.ceo_name}):</span>{" "}
          <span className="text-lg font-semibold">{formatPay(r.pay.ceo_total_pay_usd)}</span>
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground/80"><GlossaryContent {...(scopes[r.board.directors.length * 2] ? { seen: scopes[r.board.directors.length * 2] } : {})}>{r.pay.summary}</GlossaryContent></p>
      </Card>
    </div>
  );
}
