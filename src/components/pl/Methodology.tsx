import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useHousePolicy } from "@/lib/house-policy/context";
import { RULES, DEFAULT_POLICY } from "@/lib/house-policy/policy";
import { POLICY, SECTOR_POLICY_NAMES } from "@/lib/engine/policy";
import { PENALTY_POINTS as P, STRUCTURAL_PENALTIES as SP } from "@/lib/engine/scoring";
import { asSector, SECTOR_LABELS } from "@/lib/engine/sector";
import { PolicyCard, PolicyIntro } from "@/components/pl/PolicyCard";
import type { Report } from "@/lib/report-types";

const ind = RULES.find((r) => r.id === "independence")?.thresholds as Record<string, number> | undefined;
export const SCORING_RULES = [
  "Each area starts at 100. Areas with a 0% weight for a company are not scored or shown.",
  `High-risk finding −${P.high}, medium −${P.medium}, low −${P.low}. Unverified risk quotes count half. Verified strengths recover at most +6 per area in total, after all penalties; area scores stay between 0 and 100.`,
  `Default combined rule deductions: board independence below ${ind?.["minimum_pct"] ?? 67}% −${SP.independence.medium} (below ${ind?.["high_below_pct"] ?? 50}% −${SP.independence.high}); combined CEO/chair without a lead independent director −${SP.chair.no_lead_director} (other chair-structure failures −${SP.chair.other}). These include the finding and structural deductions, without duplicate AI findings.`,
  `Default combined key-person deductions: high dependency −${SP.key_person.high}, medium −${SP.key_person.medium}, plus −${SP.succession} without a disclosed succession plan. Custom severity overrides use high −${P.high}, medium −${P.medium} or low −${P.low} instead.`,
  "Overall is a weighted average of area scores using the company's effective area weights (your policy weights adjusted by its sector profile).",
  "Outcomes & board effectiveness: use company and peer-group cumulative TSR per $100 over the longest period in the Pay versus Performance table. A peer-minus-company lag above 25 points is high; 0–25 points is medium; outperformance is a strength.",
  "Disclosed activist campaigns, settlements or cooperation agreements are medium (one penalty per company). Last say-on-pay support below 80% is medium; below 70% is high. Outcomes affect scores only when their evidence is verified; TSR numbers are also checked against the cited page. Missing data is not a strength.",
  "Grade bands: A ≥90, B ≥80, C ≥70, D ≥60, E <60. The same rules apply to every company in a sector; area weights and sector-specific rules depend on the company's SEC industry code.",
  "Percentile rank compares companies in the same sector when at least 5 analysed companies share it; otherwise it compares all analysed public companies. 100 × (number with lower scores + half the number tied) ÷ total, rounded. Ties share a rank; this is not a market-wide benchmark.",
];

export function Methodology({ report, defaultOpen, showConductBenchmark = true }: { report: Report; defaultOpen?: boolean; showConductBenchmark?: boolean }) {
  const { active } = useHousePolicy();
  const [open, setOpen] = useState<string[]>(defaultOpen ? ["policy", "scoring"] : []);
  const previousOpen = useRef(open);
  useEffect(() => {
    const expand = () => { previousOpen.current = open; flushSync(() => setOpen(["policy", "scoring"])); };
    const restore = () => setOpen(previousOpen.current);
    window.addEventListener("beforeprint", expand);
    window.addEventListener("afterprint", restore);
    return () => { window.removeEventListener("beforeprint", expand); window.removeEventListener("afterprint", restore); };
  }, [open]);
  const scoringRules = [...SCORING_RULES.filter((r) => !r.startsWith("Grade bands:")), `Active grade bands: A ≥${active.grades.A}, B ≥${active.grades.B}, C ≥${active.grades.C}, D ≥${active.grades.D}, E below ${active.grades.D}.`];
  return (
    <div className="rounded-xl border bg-card shadow-soft">
      <Accordion type="multiple" value={open} onValueChange={setOpen} className="px-5">
        <AccordionItem value="policy">
          <AccordionTrigger className="text-base">Governance policy (12 rules){active.id !== DEFAULT_POLICY.id ? ` · ${active.name}` : ""}</AccordionTrigger>
          <AccordionContent>
            <PolicyIntro />
            {active.id !== DEFAULT_POLICY.id && JSON.stringify(active.rules) !== JSON.stringify(DEFAULT_POLICY.rules) && <p className="mb-3 text-sm text-muted-foreground">Your policy changes some thresholds — see My policy.</p>}
            <dl className="grid gap-4 sm:grid-cols-2">
              {showConductBenchmark && (
                <div className="rounded-lg bg-muted/50 p-4">
                  <dt className="font-medium">Controversies and conduct</dt>
                  <dd className="mt-1 space-y-2 text-sm text-muted-foreground">
                    <p>Lawsuits, regulatory fines, bribery or fraud allegations, whistleblowing cases, and culture problems.</p>
                    <p>How the board responded when something went wrong.</p>
                    <p className="text-xs">{"\n"}</p>
                  </dd>
                </div>
              )}
              {POLICY.filter(([name]) => !SECTOR_POLICY_NAMES.includes(name)).map(([name, rule]) => (
                <PolicyCard key={name} name={name} rule={rule} />
              ))}
            </dl>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="scoring" className="border-b-0">
          <AccordionTrigger className="text-base">Scoring rules{report.meta.sector ? ` · ${SECTOR_LABELS[asSector(report.meta.sector)]} profile` : ""}</AccordionTrigger>
          <AccordionContent>
            <p className="mb-3 text-sm text-muted-foreground">Verified facts are extracted once. Active policy thresholds and severity overrides determine findings and votes; the figures below describe the default deductions. Strength recovery remains capped at +6 per area. Unverified or unknown structural facts do not trigger a rule.</p>
            <ul className="space-y-2 text-sm">
              {scoringRules.map((r) => <li key={r} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{r}</li>)}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {Object.entries(report.score.weights).filter(([, v]) => v > 0).map(([k, v]) => <span key={k} className="rounded-full border px-2.5 py-1">{k} {v}%</span>)}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">{"\n"}</p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
