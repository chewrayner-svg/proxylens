import { useState } from "react";
import { GlossaryContent } from "./Glossary";
import { PrintDetails } from "./ReportUX";
import { takeawayFindings } from "@/lib/report-ux";
import { Link } from "@tanstack/react-router";
import { ExternalLink, ShieldCheck, AlertTriangle, ChevronRight } from "lucide-react";
import { Shell } from "./Shell";
import type { PrivateFlag, PrivateReport } from "@/lib/private/types";
import { PRIVATE_POLICY } from "@/lib/private/policy";
import { QuoteTranslation, QuoteTranslations } from "./QuoteTranslation";
import { privateScore } from "@/lib/private/scoring";
import { Fold, GradeTile, ReportRail, TakeawayTile, goTo, useReportFolds, type RailItem } from "./ReportLayout";

const SEV: Record<PrivateFlag["severity"], { pill: string; label: string; rank: number }> = {
  high: { pill: "bg-bad/10 text-bad", label: "High risk", rank: 0 },
  medium: { pill: "bg-warn/15 text-grade-d", label: "Medium", rank: 1 },
  low: { pill: "bg-brand/10 text-brand", label: "Low", rank: 2 },
  positive: { pill: "bg-good/10 text-good", label: "Strength", rank: 3 },
};
const label = (f: PrivateFlag) => (f.title === "Part of a group" ? "Group" : SEV[f.severity].label);

function FlagRow({ f, id, isDocument }: { f: PrivateFlag; id?: string; isDocument: boolean }) {
  return (
    <details id={id} className="report-finding group/row border-b">
      <summary className="grid cursor-pointer list-none grid-cols-[76px_minmax(0,1fr)] items-baseline gap-3 py-3.5 sm:grid-cols-[76px_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
        <span className={`rounded-md px-2 py-0.5 text-center text-[11px] font-medium ${SEV[f.severity].pill}`}>{label(f)}</span>
        <span className="min-w-0">
          <span className="font-medium transition-colors group-hover/row:text-brand"><GlossaryContent>{f.title}</GlossaryContent></span>
          <span className="mt-0.5 line-clamp-1 text-sm text-muted-foreground group-open/row:line-clamp-none">{f.explanation}</span>
        </span>
        <span className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted-foreground sm:inline-flex">
          {f.category}<ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-open/row:rotate-90" aria-hidden />
        </span>
      </summary>
      <div className="space-y-3 pb-5 sm:pl-[88px]">
        <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground/70">Policy:</span> {f.policy_rule}</p>
        {isDocument && (
          <>
            <blockquote className="border-l-2 border-brand/40 bg-muted/50 py-2 pl-4 pr-3 text-sm italic text-foreground/80">
              “{f.evidence_quote}”
              <QuoteTranslation text={f.evidence_quote} />
            </blockquote>
            <p className={`text-xs font-medium ${f.verified ? "text-good" : "text-bad"}`}>
              {f.verified ? "Quote verified" : "Quote not verified, check the source"} · page or section {f.page}
            </p>
          </>
        )}
        <div className="flex flex-wrap gap-4 text-xs">
          {f.evidence_url && (
            <a className="inline-flex items-center gap-1 text-brand hover:underline" href={f.evidence_url} target="_blank" rel="noreferrer">
              Companies House evidence <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {f.parent_company_number && (
            <Link to="/private/uk/$companyNumber" params={{ companyNumber: f.parent_company_number }} className="text-brand hover:underline">
              View parent company report
            </Link>
          )}
        </div>
      </div>
    </details>
  );
}

export function PrivateReportView({ report, capabilityId }: { report: PrivateReport; capabilityId?: string }) {
  const r = { ...report, score: privateScore(report.flags, report.score.weights) };
  const [more, setMore] = useState(false);
  useReportFolds();
  const isDocument = r.source === "document";
  const takeaways = takeawayFindings(r.flags);
  const top = r.flags.filter((f) => f.severity === "high" || f.severity === "medium").sort((a, b) => SEV[a.severity].rank - SEV[b.severity].rank).slice(0, 3);
  const count = (s: PrivateFlag["severity"]) => r.flags.filter((f) => f.severity === s).length;
  const findingsMeta = [count("high") && `${count("high")} high`, count("medium") && `${count("medium")} medium`, count("low") && `${count("low")} low`, count("positive") && `${count("positive")} ${count("positive") === 1 ? "strength" : "strengths"}`].filter(Boolean).join(" · ");
  const cov = r.score.coverage;
  const rail: RailItem[] = [
    { id: "summary", label: "Verdict" },
    { id: "red-flags", label: "Red flags" },
    { id: "questions", label: "Questions" },
    { id: "scores", label: "Scores by area" },
    { id: "full-analysis", label: "Full analysis" },
    { id: "findings", label: `All ${r.flags.length} findings`, sub: true },
    ...(r.people.length ? [{ id: "people", label: "People and control", sub: true }] : []),
    { id: "methodology", label: "Methodology", sub: true },
  ];
  const content = (
    <Shell>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-14">
        <ReportRail items={rail} isPrivate back={{ to: "/private", label: "Private companies" }} />
        <div className="min-w-0 max-w-3xl space-y-14">
          <section id="summary" className="report-section">
            {r.meta.sample && <p className="mb-4 text-sm font-semibold text-brand">Fictional sample for demonstration</p>}
            <div className="flex gap-5">
              <GradeTile grade={r.score.grade} score={r.score.overall} assessed={!cov || cov.assessed > 0} />
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">{r.title}</h1>
                <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <span>{r.company_number ? `Company ${r.company_number}` : "Confidential document"}</span>
                  <span>{r.source === "companies-house" ? "Companies House public register" : "Uploaded document, not stored"}</span>
                  {cov && <span>Coverage {cov.assessed} of {cov.total} areas{cov.provisional ? " · provisional" : ""}</span>}
                  {isDocument && <span className="inline-flex items-center gap-1 text-good"><ShieldCheck className="h-3.5 w-3.5" />{r.meta.citations_verified}/{r.meta.citations_total} quotes verified</span>}
                </p>
              </div>
            </div>
            <div className="mt-5 max-w-[65ch] text-[15px] leading-relaxed text-foreground/85">
              <p className={more ? "" : "line-clamp-3 print:line-clamp-none"}><GlossaryContent>{r.summary}</GlossaryContent></p>
              <button type="button" onClick={() => setMore(!more)} className="print-hidden mt-1 text-sm font-medium text-brand hover:underline">{more ? "Show less" : "Read full summary"}</button>
            </div>
            {r.ownership_chain && (
              <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-muted-foreground">Ownership chain:</span>
                {r.ownership_chain.map((node, index) => (
                  <span key={`${node.name}-${index}`} className="inline-flex flex-wrap items-center gap-2">
                    {index > 0 && <span aria-hidden="true" className="text-muted-foreground">→</span>}
                    {node.company_number ? (
                      <Link to="/private/uk/$companyNumber" params={{ companyNumber: node.company_number }} className="text-brand hover:underline">
                        {node.name} ({node.company_number})
                      </Link>
                    ) : node.evidence_url ? (
                      <a href={node.evidence_url} target="_blank" rel="noreferrer" className="text-brand hover:underline" title={node.control?.join(", ")}>
                        {node.name}{node.kind ? ` (${node.kind})` : ""}
                      </a>
                    ) : <span>{node.name}{node.kind ? ` (${node.kind})` : ""}</span>}
                  </span>
                ))}
              </p>
            )}
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <TakeawayTile label="Biggest risk" dot="bg-bad" {...(takeaways.risk ? { target: `finding-${r.flags.indexOf(takeaways.risk)}` } : {})}>{takeaways.risk?.title ?? "No risk finding identified"}</TakeawayTile>
              <TakeawayTile label="Biggest strength" dot="bg-good" {...(takeaways.strength ? { target: `finding-${r.flags.indexOf(takeaways.strength)}` } : {})}>{takeaways.strength?.title ?? "No positive finding identified"}</TakeawayTile>
              <TakeawayTile label="Ask the founders first" dot="bg-brand" {...(r.questions.length ? { target: "questions" } : {})}>{r.questions[0] ?? "No founder question generated"}</TakeawayTile>
            </div>
          </section>

          <section id="red-flags" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Top red flags</h2>
            <p className="mt-1 text-sm text-muted-foreground">{top.length ? "The most serious findings. Open one to see the evidence." : "No high or medium risk findings."}</p>
            {top.length > 0 && <div className="mt-4 border-t">{top.map((f) => <FlagRow key={f.title} f={f} isDocument={isDocument} />)}</div>}
            <button type="button" onClick={() => goTo("findings")} className="print-hidden mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              See all {r.flags.length} findings<ChevronRight className="h-4 w-4" />
            </button>
          </section>

          {r.questions.length > 0 && (
            <section id="questions" className="report-section">
              <h2 className="text-lg font-semibold tracking-tight">Questions to ask the founders</h2>
              <ol className="mt-4 border-t">
                {r.questions.map((q, i) => (
                  <li key={q} className="grid grid-cols-[28px_minmax(0,1fr)] gap-2 border-b py-3 text-[15px] leading-relaxed">
                    <span className="tabular-nums text-muted-foreground">{i + 1}.</span>
                    <span><GlossaryContent>{q}</GlossaryContent></span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section id="scores" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Scores by area</h2>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Out of 100. The percentage is how much each area counts towards the grade.</p>
            <ul className="space-y-4">
              {Object.entries(r.score.weights).filter(([, weight]) => weight > 0).map(([category]) => {
                const value = r.score.by_category[category];
                const tone = value === undefined ? "" : value >= 80 ? "bg-good" : value >= 60 ? "bg-warn" : "bg-bad";
                const text = value === undefined ? "text-muted-foreground" : value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad";
                return (
                  <li key={category}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className={value === undefined ? "font-medium text-muted-foreground" : "font-medium"}>{category} <span className="font-normal text-muted-foreground">· {r.score.weights[category]}%</span></span>
                      <span className={`font-semibold tabular-nums ${text}`}>{value ?? "Not assessed"}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      {value !== undefined && <div className={`animate-bar h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="full-analysis" className="report-section">
            <h2 className="text-lg font-semibold tracking-tight">Full analysis</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">Everything behind the verdict, folded away until you need it.</p>
            <div>
              <Fold id="findings" title="All findings" meta={findingsMeta}>
                <div className="border-t">{r.flags.map((f, i) => <FlagRow key={f.title + i} id={`finding-${i}`} f={f} isDocument={isDocument} />)}</div>
              </Fold>
              {r.people.length > 0 && (
                <Fold id="people" title="People and control" meta={`${r.people.length} ${r.people.length === 1 ? "person" : "people"}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr><th className="py-2 pr-4 font-medium">Name and role</th><th className="pr-4 font-medium">Appointed</th><th className="pr-4 font-medium">Control or appointments</th><th className="font-medium">Company links</th></tr>
                      </thead>
                      <tbody>
                        {r.people.map((p, i) => (
                          <tr key={i} className="border-b align-top">
                            <td className="py-3 pr-4"><span className="font-medium">{p.name}</span><p className="text-xs text-muted-foreground">{p.role}</p></td>
                            <td className="py-3 pr-4 tabular-nums">{p.appointed}</td>
                            <td className="py-3 pr-4">{p.control?.join(", ") ?? (p.active_appointments === undefined ? "Not checked" : `${p.active_appointments} active appointments`)}</td>
                            <td className="py-3">{p.dissolved === undefined ? "—" : `${p.dissolved} dissolved · ${p.liquidation} liquidation · ${p.administration} administration`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Fold>
              )}
              <Fold id="methodology" title="Methodology and sources" meta={r.meta.limitations.length ? `${r.meta.limitations.length} limitations` : undefined}>
                <div className="space-y-4 text-sm">
                  <p className="text-muted-foreground">
                    Each area starts at 100. High −24, medium −12, low −4, strength +6; unverified negative findings receive half the penalty.
                    Area scores are capped at 0–100. Overall = round(sum of area score × weight / 100). Grades: A ≥85, B ≥75, C ≥65, D ≥50, E &lt;50.
                  </p>
                  {isDocument && <ul className="space-y-2">{PRIVATE_POLICY.map(([c, p]) => <li key={c}><span className="font-medium">{c}:</span> {p}</li>)}</ul>}
                  {r.meta.limitations.length > 0 && (
                    <ul className="space-y-2 text-muted-foreground">
                      {r.meta.limitations.map((l) => <li key={l} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{l}</li>)}
                    </ul>
                  )}
                  {r.source === "companies-house" ? (
                    <p className="text-xs text-muted-foreground">
                      Source: Companies House public register. Contains public sector information licensed under the{" "}
                      <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer" className="underline">Open Government Licence v3.0</a>.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">The uploaded document is not stored. This report is accessible to anyone with its private link, so don't share it publicly.</p>
                  )}
                  <p className="text-xs text-muted-foreground">Analysed by {r.meta.model} in {r.meta.seconds}s.</p>
                </div>
              </Fold>
            </div>
          </section>
          <PrintDetails isPrivate source={r.source === "companies-house" ? `Companies House · company ${r.company_number ?? ""}` : "Confidential uploaded document"} date={r.meta.generated_at} />
        </div>
      </div>
    </Shell>
  );
  return capabilityId ? <QuoteTranslations report={r} reference={{ source: "private", id: capabilityId }}>{content}</QuoteTranslations> : content;
}
