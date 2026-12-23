/** Combines number and filing checks into one level. It is never an input to the governance grade. */
import { sectorForSic } from "@/lib/engine/sector";
import { eventChecks, type FilingRow } from "./events";
import { latestPair, numberChecks, type AccountingCheck } from "./metrics";
import { selectAnnualFacts, type CompanyFacts } from "./xbrl";

export type AccountingLevel = "elevated" | "watch" | "clear" | "not_assessed";
export type AccountingAssessment = {
  cik: string;
  company: string;
  asOf: string;
  fiscalYearEnd: string | null;
  level: AccountingLevel;
  raised: number;
  completed: number;
  checks: AccountingCheck[];
};
const COUNTED = new Set(["high", "medium"]);
/** Elevated: one high-severity check, or three medium ones. Watch: one or two medium ones. */
export function accountingLevel(checks: AccountingCheck[]): AccountingLevel {
  const counted = checks.filter((c) => COUNTED.has(c.severity));
  const raised = counted.filter((c) => c.status === "flagged");
  if (raised.some((c) => c.severity === "high") || raised.length >= 3) return "elevated";
  if (raised.length) return "watch";
  return counted.some((c) => c.status === "clear") ? "clear" : "not_assessed";
}

/** A year-end older than this no longer describes the company being assessed. */
const MAX_FACT_AGE_DAYS = 550;
export function assessAccounting(input: {
  cik: string;
  company: string;
  sic: number | null;
  facts: CompanyFacts | null;
  filings: FilingRow[];
  filingsCoveredFrom: string;
  asOf: string;
}): AccountingAssessment {
  const { cik, company, sic, asOf } = input;
  const empty = { cik, company, sic, years: [] };
  const selected = input.facts
    ? selectAnnualFacts(input.facts, sic, { asOfDate: asOf, years: 2 })
    : empty;
  const newest = selected.years[0]?.periodEnd;
  const fresh =
    newest !== undefined && (Date.parse(asOf) - Date.parse(newest)) / 86400000 <= MAX_FACT_AGE_DAYS;
  const annual = fresh ? selected : empty;
  const checks = [
    ...numberChecks(annual, sectorForSic(sic) === "financials"),
    ...eventChecks(input.filings, asOf, input.filingsCoveredFrom),
  ];
  const counted = checks.filter((c) => COUNTED.has(c.severity));
  return {
    cik,
    company,
    asOf,
    fiscalYearEnd: latestPair(annual)?.[0].periodEnd ?? null,
    level: accountingLevel(checks),
    raised: counted.filter((c) => c.status === "flagged").length,
    completed: counted.filter((c) => c.status === "flagged" || c.status === "clear").length,
    checks,
  };
}
