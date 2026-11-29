import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GlossaryContent } from "./Glossary";
import { glossaryScopes } from "@/lib/glossary";
import { KeyTakeaways, ReportActions, ReportMenu, PrintDetails } from "./ReportUX";
import { takeawayFindings } from "@/lib/report-ux";
import { Link } from "@tanstack/react-router";
import { ExternalLink, ShieldCheck, AlertTriangle } from "lucide-react";
import { Shell, GradeBadge } from "./Shell";
import type { PrivateReport } from "@/lib/private/types";
import { PRIVATE_POLICY } from "@/lib/private/policy";
import { QuoteTranslation, QuoteTranslations } from "./QuoteTranslation";
import { privateScore } from '@/lib/private/scoring';
const severityStyle = {
  high: "border-l-bad",
  medium: "border-l-warn",
  low: "border-l-brand",
  positive: "border-l-good",
};
export function PrivateReportView({ report, capabilityId }: { report: PrivateReport; capabilityId?: string }) {
  const r = { ...report, score: privateScore(report.flags, report.score.weights) };
  const [showAll, setShowAll] = useState(false);
  const takeaways = takeawayFindings(r.flags);
  const scopes = glossaryScopes(r.flags.flatMap(f => [f.title, f.explanation]));
  const content = (
    <Shell>
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <KeyTakeaways {...(takeaways.risk ? { risk: takeaways.risk.title, riskTarget: `finding-${r.flags.indexOf(takeaways.risk)}` } : {})} {...(takeaways.strength ? { strength: takeaways.strength.title, strengthTarget: `finding-${r.flags.indexOf(takeaways.strength)}` } : {})} vote={r.questions[0] ?? "No founder question provided"} voteTarget="questions" isPrivate onFindings={() => setShowAll(true)} />
        <Link to="/private" className="text-sm text-brand">
          ← Private companies
        </Link>
        {r.meta.sample && (
          <p className="font-semibold text-brand">Fictional sample for demonstration</p>
        )}
        <header id="summary" className="flex flex-col gap-6 border-b pb-8 sm:flex-row">
          <GradeBadge grade={r.score.grade} score={r.score.overall} size="lg" coverage={r.score.coverage} />
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold">{r.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {r.company_number ? `Company ${r.company_number} · ` : "Confidential document · "}
              {r.meta.model} · {r.meta.seconds}s
            </p>
            <p className="mt-4 leading-relaxed"><GlossaryContent>{r.summary}</GlossaryContent></p>
            <ReportActions isPrivate />
            {r.ownership_chain && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <strong>Ownership chain:</strong>
                {r.ownership_chain.map((node, index) => (
                  <span key={`${node.name}-${index}`} className="inline-flex flex-wrap items-center gap-2">
                    {index > 0 && <span aria-hidden="true">→</span>}
                    {node.company_number ? (
                      <Link to="/private/uk/$companyNumber" params={{ companyNumber: node.company_number }} className="text-brand underline">
                        {node.name} ({node.company_number})
                      </Link>
                    ) : node.evidence_url ? (
                      <a href={node.evidence_url} target="_blank" rel="noreferrer" className="text-brand underline" title={node.control?.join(", ")}>
                        {node.name}{node.kind ? ` (${node.kind})` : ""}
                      </a>
                    ) : <span>{node.name}{node.kind ? ` (${node.kind})` : ""}</span>}
                  </span>
                ))}
              </div>
            )}
            {r.source === "document" && (
              <p className="mt-3 inline-flex items-center gap-2 text-sm text-good">
                <ShieldCheck className="h-4 w-4" />
                {r.meta.citations_verified}/{r.meta.citations_total} citations verified
              </p>
            )}
          </div>
        </header>
        <ReportMenu sections={[["Summary", "summary"], ["Findings", "findings"], ...(r.people.length ? [["People", "people"] as [string,string]] : []), ["Methodology", "methodology"], ["Questions", "questions"]]} />
        {r.source === "companies-house" ? (
          <p className="text-sm text-muted-foreground">
            Source: Companies House public register. Contains public sector information licensed
            under the{" "}
            <a
              href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              Open Government Licence v3.0
            </a>
            .
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            The uploaded document is not stored. This generated report is accessible to anyone with
            its private link; do not share it publicly.
          </p>
        )}
        <section>
          <h2 className="text-xl font-semibold">Scores by area</h2>
          <div className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2">
            {Object.entries(r.score.weights).filter(([, weight]) => weight > 0).map(([category]) => {
              const value = r.score.by_category[category];
              return (
              <div key={category}>
                <div className="mb-2 flex justify-between text-sm">
                  <span className={value === undefined ? 'text-muted-foreground' : ''}>
                    {category} · {r.score.weights[category]}%
                  </span>
                  <strong className={value === undefined ? 'text-muted-foreground' : ''}>{value ?? 'Not assessed'}</strong>
                </div>
                <progress
                  className={`h-2 w-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-current ${value === undefined ? 'text-muted-foreground' : value >= 80 ? "text-good" : value >= 60 ? "text-warn" : "text-bad"}`}
                  max={100}
                  value={value ?? 0}
                />
              </div>
              );
            })}
          </div>
        </section>
        <section id="findings">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Findings</h2><Button size="sm" variant="outline" className="print-hidden" onClick={() => setShowAll(!showAll)}>{showAll ? "Show high & medium only" : `Show all ${r.flags.length} findings`}</Button></div>
          {!showAll && !r.flags.some(f => f.severity === "high" || f.severity === "medium") && <p className="print-hidden mt-4 text-sm text-muted-foreground">No high or medium risk findings. Expand to see low-risk findings and strengths.</p>}
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {r.flags.map((f, i) => (
              <article
                key={i}
                id={`finding-${i}`}
                className={`report-finding ${!showAll && f.severity !== "high" && f.severity !== "medium" ? "finding-collapsed" : ""} space-y-3 rounded-lg border border-l-4 bg-card p-5 ${severityStyle[f.severity]}`}
              >
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  {f.severity === "positive" ? "Strength" : f.title === "Part of a group" ? "Group structure" : f.severity + " risk"} · {f.category}
                </p>
                <h3 className="font-semibold"><GlossaryContent {...(scopes[i * 2] ? { seen: scopes[i * 2] } : {})}>{f.title}</GlossaryContent></h3>
                <p className="text-sm"><GlossaryContent {...(scopes[i * 2 + 1] ? { seen: scopes[i * 2 + 1] } : {})}>{f.explanation}</GlossaryContent></p>
                {f.parent_company_number && (
                  <Link to="/private/uk/$companyNumber" params={{ companyNumber: f.parent_company_number }} className="block text-sm text-brand underline">
                    View parent company report
                  </Link>
                )}
                <p className="text-xs text-muted-foreground">Policy: {f.policy_rule}</p>
                {r.source === "document" && (
                  <>
                    <blockquote className="border-l-2 border-brand/40 pl-3 text-sm italic">
                      “{f.evidence_quote}”
                      <QuoteTranslation text={f.evidence_quote} />
                    </blockquote>
                    <p className={f.verified ? "text-xs text-good" : "text-xs text-bad"}>
                      {f.verified ? "Quote verified" : "Quote not verified — check source"} · page /
                      section {f.page}
                    </p>
                  </>
                )}
                {f.evidence_url && (
                  <a
                    className="inline-flex items-center gap-1 text-xs text-brand"
                    href={f.evidence_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Companies House evidence <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
        {!!r.people.length && (
          <section id="people">
            <h2 className="text-xl font-semibold">People and control</h2>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-4">Name / role</th>
                    <th className="pr-4">Appointed</th>
                    <th className="pr-4">Control / appointments</th>
                    <th>Company links</th>
                  </tr>
                </thead>
                <tbody>
                  {r.people.map((p, i) => (
                    <tr key={i} className="border-b">
                      <td className="py-4 pr-4">
                        <strong>{p.name}</strong>
                        <p className="text-xs text-muted-foreground">{p.role}</p>
                      </td>
                      <td className="pr-4">{p.appointed}</td>
                      <td className="pr-4">
                        {p.control?.join(", ") ??
                          (p.active_appointments === undefined
                            ? "Not checked"
                            : `${p.active_appointments} active appointments`)}
                      </td>
                      <td>
                        {p.dissolved === undefined
                          ? "—"
                          : `${p.dissolved} dissolved · ${p.liquidation} liquidation · ${p.administration} administration`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <section id="methodology" className="border-t pt-6">
          <h2 className="text-xl font-semibold">Methodology</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Each area starts at 100. High −24, medium −12, low −4, strength +6; unverified negative
            findings receive half the penalty. Area scores are capped at 0–100. Overall = round(sum
            of area score × weight / 100). Grades: A ≥85, B ≥75, C ≥65, D ≥50, E &lt;50.
          </p>
          {r.source === "document" && (
            <ul className="mt-4 space-y-2 text-sm">
              {PRIVATE_POLICY.map(([c, p]) => (
                <li key={c}>
                  <strong>{c}:</strong> {p}
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
            {r.meta.limitations.map((l) => (
              <li key={l} className="flex gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {l}
              </li>
            ))}
          </ul>
        </section>
        <section id="questions" className="border-t pt-6">
          <h2 className="text-xl font-semibold">Questions to ask the founders</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5">
            {r.questions.map((q) => (
              <li key={q}><GlossaryContent>{q}</GlossaryContent></li>
            ))}
          </ol>
        </section>
        <PrintDetails isPrivate source={r.source === "companies-house" ? `Companies House · company ${r.company_number ?? ""}` : "Confidential uploaded document"} date={r.meta.generated_at} />
      </div>
    </Shell>
  );
  return capabilityId ? <QuoteTranslations report={r} reference={{ source: "private", id: capabilityId }}>{content}</QuoteTranslations> : content;
}
