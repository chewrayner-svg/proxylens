import { createFileRoute, notFound, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
import { KeyTakeaways, ReportActions, ReportMenu, PrintDetails } from "@/components/pl/ReportUX";
import { takeawayFindings, voteTakeaway } from "@/lib/report-ux";
import { LensBand } from "@/components/pl/Lens";
import { analysisState } from "@/lib/analysis-state";
import { ExternalLink, CheckCircle2, AlertTriangle, ArrowLeft } from "lucide-react";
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
import { PublicChatter } from "@/components/PublicChatter";
import { DigDeeperButton, DigDeeperProvider } from "@/components/pl/DigDeeper";

export const Route = createFileRoute("/report/$ticker")({
  loader: ({ params }) => {
    const t = params.ticker.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(t)) throw notFound();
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
          { name: "description", content: "Independent, citation-verified proxy voting guidance." },
          { property: "og:title", content: t },
          {
            property: "og:description",
            content: "Independent, citation-verified proxy voting guidance.",
          },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary_large_image" },
        ],
      };
    }
    const scored = evaluateReport(r, DEFAULT_POLICY);
    const t = `${r.meta.company} (${r.meta.ticker}) governance report — Grade ${scored.score.grade} · ProxyLens`;
    const d = `Score ${scored.score.overall}/100. Balanced lens. Voting guidance on ${r.proposals.length} resolutions from the ${r.meta.form} filed ${formatDate(r.meta.filing_date)}.`;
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
  const [showAllFindings, setShowAllFindings] = useState(false);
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
  const r = evaluateReport(source, active);
  const baseline = evaluateReport(source, DEFAULT_POLICY);
  const takeaways = takeawayFindings(r.flags);
  const { data: cohort } = useQuery(allReportsQuery);
  const scoredCohort = usePolicyReports(cohort ?? []);
  const ranks = cohort ? [...scoredCohort.filter((item) => item.meta.ticker !== r.meta.ticker), r] : null;
  return (
    <QuoteTranslations report={source} reference={{ source: "public", id: source.meta.ticker }}>
    <DigDeeperProvider key={source.meta.ticker + source.meta.url} ticker={source.meta.ticker} reportUrl={source.meta.url}>
    <Shell>
      <div className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
        <KeyTakeaways {...(takeaways.risk ? { risk: takeaways.risk.title, riskTarget: `finding-${r.flags.indexOf(takeaways.risk)}` } : {})} {...(takeaways.strength ? { strength: takeaways.strength.title, strengthTarget: `finding-${r.flags.indexOf(takeaways.strength)}` } : {})} vote={voteTakeaway(r.proposals)} voteTarget="votes" onFindings={() => setShowAllFindings(true)} />
        <Link
          to="/"
          className="print-hidden inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          All reports
        </Link>
        <Header r={r} />
        <ReportMenu sections={[["Summary", "summary"], ["Findings", "findings"], ...(r.board.directors.length ? [["Board", "board"] as [string,string]] : []), ["Map", "map-link"], ["Methodology", "methodology"], ["How to vote", "votes"]]} />
        <LensBand source={source} baselineGrade={baseline.score.grade} grade={r.score.grade} changes={r.policy_changes} factsReady={r.facts_ready} />
        {!r.facts_ready && <p className="text-sm text-muted-foreground">{factError ?? "Extracting verified facts once; saved default scores and votes are shown until complete."}</p>}
        {ranks && (() => { const p = sectorPercentile({ overall: r.score.overall, sector: asSector(r.meta.sector) }, ranks.map((item) => ({ overall: item.score.overall, sector: asSector(item.meta.sector) }))); return <p className="text-sm text-muted-foreground">Percentile rank: <strong className="text-foreground">{p.rank}</strong> · {p.label}</p>; })()}
        <Button asChild variant="outline" id="map-link" className="print-hidden w-fit">
          <Link to="/map" search={{ companies: r.meta.ticker }}>
            View relationship map
            <ExternalLink className="h-4 w-4" />
          </Link>
        </Button>
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Scores by area">
            <Card>
              <Bars r={r} />
            </Card>
          </Section>
          <Section title="Key-person risk">
            <KeyPerson r={r} />
          </Section>
        </div>
        {r.outcomes && <OutcomesView r={r} />}
        <Findings r={r} showAll={showAllFindings} onShowAll={setShowAllFindings} />
        <FollowThread ticker={r.meta.ticker} flags={r.flags} />
        <PublicChatter ticker={r.meta.ticker} />
        <Section title="Board of directors" id="board">
          <Board r={r} />
        </Section>
        <Section title="Methodology" id="methodology">
          <Methodology report={r} />
        </Section>
        <Section title="How to vote" id="votes">
          {r.proposals.length ? <Votes r={r} /> : <Card><p className="text-sm text-muted-foreground">No upcoming shareholder vote in this filing.</p></Card>}
        </Section>
        <PrintDetails source={`${r.meta.form} · ${r.meta.url}`} date={r.meta.filing_date} />
      </div>
    </Shell>
    </DigDeeperProvider>
    </QuoteTranslations>
  );
}

function OutcomesView({ r }: { r: Report }) {
  const outcomes = r.outcomes;
  if (!outcomes) return null;
  const tsr = outcomes.tsr;
  const pay = outcomes.say_on_pay;
  return (
    <Section title="Outcomes & board effectiveness">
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
    </Section>
  );
}

function Header({ r }: { r: Report }) {
  const kp = r.key_person.dependency_level;
  const tiles = [
    {
      l: "Board independence",
      v: `${r.score.board_independence_pct}%`,
      s: `${r.score.directors_independent} of ${r.score.directors_total} directors`,
    },
    {
      l: "CEO is also chair",
      v: r.board.ceo_is_chair ? "Yes" : "No",
      s: r.board.has_lead_independent_director
        ? "Lead independent director"
        : "No lead independent director",
    },
    {
      l: "Key-person risk",
      v: (kp[0] ?? "").toUpperCase() + kp.slice(1),
      s: r.key_person.person,
      c: toneText[depTone[kp]],
    },
    {
      l: "Citations verified",
      v: `${r.meta.citations_verified}/${r.meta.citations_total}`,
      s: "Matched in filing",
      icon: true,
    },
  ];
  const scopes = glossaryScopes([r.meta.form, r.company_summary, ...tiles.flatMap(t => [t.l, t.s])]);
  return (
    <Card className="animate-fade-up">
      <div id="summary" className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <GradeBadge grade={r.score.grade} score={r.score.overall} size="lg" coverage={r.score.coverage} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{r.meta.company}</h1>
            <span className="rounded-md bg-muted px-2 py-0.5 text-sm font-semibold">
              {r.meta.ticker}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            <GlossaryContent {...(scopes[0] ? { seen: scopes[0] } : {})}>{r.meta.form}</GlossaryContent> filed {formatDate(r.meta.filing_date)} · {r.meta.pages} pages
            {r.meta.url && (
              <>
                {" · "}
                <a href={r.meta.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                  {r.meta.source_type === "uk-annual-report" ? "Filing history at Companies House" : "Source filing on SEC EDGAR"}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </>
            )}
          </p>
          {r.meta.source_label && (
            <p className="mt-3 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm text-foreground/85">{r.meta.source_label}</p>
          )}
          {r.meta.source_type === "limited" && (
            <div className="mt-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
              <span className="mr-2 rounded-full bg-warn/20 px-2 py-0.5 text-xs font-semibold">Lower confidence</span>
              Board, pay and voting details are not available from these filings. Upload the annual report below for a full analysis.
              <UploadAnnualReport />
            </div>
          )}
          <p className="mt-3">
            <Link to="/methodology" hash="sector-profiles" className="inline-flex flex-wrap items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted">
              Scored under: {SECTOR_LABELS[asSector(r.meta.sector)]} profile
              {r.meta.sic ? <span className="font-normal text-muted-foreground">(SIC {r.meta.sic}{r.meta.sic_description ? ` ${r.meta.sic_description}` : ""})</span> : !r.meta.sector ? <span className="font-normal text-muted-foreground">(industry code pending re-analysis)</span> : null}
            </Link>
          </p>
          {r.meta.incorporation && (
            <p className="mt-2 text-sm text-muted-foreground">
              Incorporated in: <span className="font-medium text-foreground">{r.meta.incorporation}</span>
              <span className="text-xs"> · neutral fact; shareholder rights depend on where a company is incorporated</span>
            </p>
          )}
          <p className="mt-4 text-[15px] leading-relaxed text-foreground/85"><GlossaryContent {...(scopes[1] ? { seen: scopes[1] } : {})}>{r.company_summary}</GlossaryContent></p>
          <ReportActions />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <div key={t.l} className="rounded-xl bg-muted/60 p-4">
            <div className="text-xs text-muted-foreground"><GlossaryContent {...(scopes[i * 2 + 2] ? { seen: scopes[i * 2 + 2] } : {})}>{t.l}</GlossaryContent></div>
            <div className={`mt-1 flex items-center gap-1.5 text-2xl font-semibold ${t.c ?? ""}`}>
              {t.icon && <CheckCircle2 className="h-5 w-5 text-good" />}
              {t.v}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground"><GlossaryContent {...(scopes[i * 2 + 3] ? { seen: scopes[i * 2 + 3] } : {})}>{t.s}</GlossaryContent></div>
          </div>
        ))}
      </div>
    </Card>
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

function Votes({ r }: { r: PolicyReport }) {
  const scopes = glossaryScopes(r.proposals.flatMap(p => [p.title, p.rationale]));
  const pill = (g: Guidance) => (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${guideStyle[g]}`}
    >
      {g}
    </span>
  );
  return (
    <>
      <div className="vote-desktop hidden overflow-hidden rounded-2xl border bg-card shadow-soft md:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Resolution</th>
              <th className="px-4 py-3">Board says</th>
              <th className="px-4 py-3">ProxyLens</th>
              <th className="px-4 py-3">Rationale</th>
            </tr>
          </thead>
          <tbody>
            {r.proposals.map((p, i) => (
              <tr key={p.number} className="border-t align-top">
                <td className="px-4 py-4 font-semibold">{p.number}</td>
                <td className="w-1/4 px-4 py-4 font-medium"><GlossaryContent {...(scopes[i * 2] ? { seen: scopes[i * 2] } : {})}>{p.title}</GlossaryContent></td>
                <td className="px-4 py-4 text-muted-foreground">{p.board_recommendation}</td>
                <td className="px-4 py-4">{pill(p.guidance)}</td>
                <td className="px-4 py-4 text-foreground/80">
                  <VoteTriggers p={p} /><GlossaryContent {...(scopes[i * 2 + 1] ? { seen: scopes[i * 2 + 1] } : {})}>{p.rationale}</GlossaryContent> <span className="text-xs text-muted-foreground">(p. {p.page})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="vote-mobile space-y-3 md:hidden">
        {r.proposals.map((p, i) => (
          <Card key={p.number} className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <span className="font-medium">
                {p.number}. <GlossaryContent {...(scopes[i * 2] ? { seen: scopes[i * 2] } : {})}>{p.title}</GlossaryContent>
              </span>
              {pill(p.guidance)}
            </div>
            <p className="text-xs text-muted-foreground">Board says: {p.board_recommendation}</p>
            <div className="text-sm text-foreground/80">
              <VoteTriggers p={p} /><GlossaryContent {...(scopes[i * 2 + 1] ? { seen: scopes[i * 2 + 1] } : {})}>{p.rationale}</GlossaryContent> <span className="text-xs text-muted-foreground">(p. {p.page})</span>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function VoteTriggers({ p }: { p: PolicyReport["proposals"][number] }) {
  return <div className="mb-2 space-y-1 text-xs"><p className="font-medium">Triggered rules: {p.triggered_rules.length ? p.triggered_rules.join("; ") : "None"}</p>{p.director_votes.map(v => <p key={v.name}>{v.name}: <strong>{v.guidance}</strong>{v.triggered_rules.length ? ` — ${v.triggered_rules.join("; ")}` : ""}</p>)}<p className="pt-1 text-muted-foreground">AI rationale (context)</p></div>;
}

function Findings({ r, showAll, onShowAll }: { r: Report; showAll: boolean; onShowAll: (value: boolean) => void }) {
  const scopes = glossaryScopes(r.flags.flatMap(x => [x.title, x.explanation, x.policy_rule]));
  return <Section title="Findings" id="findings" aside={<Button variant="outline" size="sm" className="print-hidden" onClick={() => onShowAll(!showAll)}>{showAll ? "Show high & medium only" : `Show all ${r.flags.length} findings`}</Button>}>
    <div className="grid gap-4 md:grid-cols-2">
      {r.flags.map((x, i) => <div id={`finding-${i}`} key={x.title + i} className={`report-finding ${!showAll && x.severity !== "high" && x.severity !== "medium" ? "finding-collapsed" : ""}`}><FlagCard x={x} url={r.meta.url} scopes={scopes.slice(i * 3, i * 3 + 3)} /></div>)}
      {!showAll && !r.flags.some(x => x.severity === "high" || x.severity === "medium") && <p className="print-hidden text-sm text-muted-foreground">No high or medium risk findings. Expand to see low-risk findings and strengths.</p>}
    </div>
  </Section>;
}

function FlagCard({ x, url, scopes }: { x: Flag; url: string; scopes: Set<string>[] }) {
  const s = sevStyle[x.severity];
  return (
    <article
      className={`animate-fade-up space-y-3 rounded-2xl border border-l-4 bg-card p-5 shadow-soft ${s.border}`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${s.pill}`}>{s.label}</span>
        <span className="text-muted-foreground">{x.category}</span>
      </div>
      <h3 className="font-semibold leading-snug"><GlossaryContent {...(scopes[0] ? { seen: scopes[0] } : {})}>{x.title}</GlossaryContent></h3>
      <p className="text-sm leading-relaxed text-foreground/80"><GlossaryContent {...(scopes[1] ? { seen: scopes[1] } : {})}>{x.explanation}</GlossaryContent></p>
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground/70">Policy:</span> <GlossaryContent {...(scopes[2] ? { seen: scopes[2] } : {})}>{x.policy_rule}</GlossaryContent>
      </p>
      <Quote text={x.evidence_quote} />
      <Verified ok={x.verified} page={x.page} url={url} />
      <DigDeeperButton flag={x} />
    </article>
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
