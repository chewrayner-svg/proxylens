import type { Report } from "../report-types";
import { verifyFacts, factCitationCounts } from "../house-policy/facts";
import { evaluateReport } from "../house-policy/evaluate";
import { DEFAULT_POLICY } from "../house-policy/policy";
import { normalizeQuote, verifyQuote } from "./scoring";
import { verifyOutcomes } from "./outcomes";

/** Offline correction from the actual document: no model, no narrative changes. */
export function reverifyReport(input: Report, pages: string[]): Report {
  const report = structuredClone(input);
  const normalized = pages.map(normalizeQuote);
  for (const item of [...report.flags, report.key_person]) {
    [item.verified, item.page] = verifyQuote(item.evidence_quote, item.page, normalized);
  }
  if (report.outcomes) report.outcomes = verifyOutcomes(report.outcomes, pages);
  if (report.facts) {
    report.facts = verifyFacts(report.facts, pages, Number(report.meta.filing_date.slice(0, 4)));
    const counts = factCitationCounts(report.facts);
    if (report.facts_meta) report.facts_meta = { ...report.facts_meta, citations_verified: counts.verified, citations_total: counts.total };
  }
  const citations = [...report.flags, report.key_person, ...(report.outcomes?.activism ?? []), ...(report.outcomes?.tsr ? [report.outcomes.tsr] : []), ...(report.outcomes?.say_on_pay ? [report.outcomes.say_on_pay] : [])];
  const unique = new Map(citations.map(c => [`${c.page}:${normalizeQuote(c.evidence_quote)}`, c]));
  report.meta.citations_total = unique.size;
  report.meta.citations_verified = [...unique.values()].filter(c => c.verified).length;
  report.score = evaluateReport(report, DEFAULT_POLICY).score;
  return report;
}