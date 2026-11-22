import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { Report } from "@/lib/report-types";

export const SCORING_RULES = [
  "Each area starts at 100.",
  "High-risk finding −24, medium −12, low −4. Unverified risk quotes count half. Verified strengths recover at most +6 per area in total, after all penalties; area scores stay between 0 and 100.",
  "Board: independence below 67% −10 (below 50% −20); combined CEO/chair without a lead independent director −10.",
  "Key person: high dependency −20, medium −10, plus −10 without a disclosed succession plan.",
  "Overall is a weighted average of area scores using the area weights.",
  "Outcomes & board effectiveness: use company and peer-group cumulative TSR per $100 over the longest period in the Pay versus Performance table. A peer-minus-company lag above 25 points is high; 0–25 points is medium; outperformance is a strength.",
  "Disclosed activist campaigns, settlements or cooperation agreements are medium (one penalty per company). Last say-on-pay support below 80% is medium; below 70% is high. Outcomes affect scores only when their evidence is verified; TSR numbers are also checked against the cited page. Missing data is not a strength.",
  "Grade bands: A ≥90, B ≥80, C ≥70, D ≥60, E <60. The same rules apply to every company.",
  "Percentile rank compares all analysed public companies: 100 × (number with lower scores + half the number tied) ÷ total companies, rounded to a whole percentile. Ties share a rank; this is not a market-wide benchmark.",
];

export function Methodology({ report, defaultOpen, showConductBenchmark = true }: { report: Report; defaultOpen?: boolean; showConductBenchmark?: boolean }) {
  return (
    <div className="rounded-xl border bg-card shadow-soft">
      <Accordion type="multiple" defaultValue={defaultOpen ? ["policy", "scoring"] : []} className="px-5">
        <AccordionItem value="policy">
          <AccordionTrigger className="text-base">Governance policy ({report.policy.length} rules{showConductBenchmark ? " + benchmark" : ""})</AccordionTrigger>
          <AccordionContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              {showConductBenchmark && (
                <div className="rounded-lg bg-muted/50 p-4">
                  <dt className="font-medium">Controversies and conduct</dt>
                  <dd className="mt-1 space-y-2 text-sm text-muted-foreground">
                    <p>Lawsuits, regulatory fines, bribery or fraud allegations, whistleblowing cases, and culture problems.</p>
                    <p>How the board responded when something went wrong.</p>
                    <p className="text-xs">Additional benchmark, not included i.</p>
                  </dd>
                </div>
              )}
              {report.policy.map((p) => (
                <div key={p.name} className="rounded-lg bg-muted/50 p-4">
                  <dt className="font-medium">{p.name}</dt>
                  <dd className="mt-1 text-sm text-muted-foreground">{p.rule}</dd>
                </div>
              ))}
            </dl>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="scoring" className="border-b-0">
          <AccordionTrigger className="text-base">Scoring rules</AccordionTrigger>
          <AccordionContent>
            <ul className="space-y-2 text-sm">
              {SCORING_RULES.map((r) => <li key={r} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{r}</li>)}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {Object.entries(report.score.weights).map(([k, v]) => <span key={k} className="rounded-full border px-2.5 py-1">{k} {v}%</span>)}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Analysed by {report.meta.model}</p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
