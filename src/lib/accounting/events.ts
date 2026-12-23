/** Accounting warning signs read from SEC form types and 8-K item numbers, never from filing text. */
import type { AccountingCheck, CheckSeverity } from "./metrics";
import { isIsoDate } from "./xbrl";

export type FilingColumns = {
  form: string[];
  filingDate: string[];
  items: string[];
  accessionNumber: string[];
  primaryDocument: string[];
};
export type FilingRow = {
  form: string;
  filed: string;
  items: string[];
  accession: string;
  document: string;
};
export const EVENT_WINDOW_MONTHS = 24;

export function filingRows(columns: FilingColumns): FilingRow[] {
  return columns.form.map((form, i) => ({
    form,
    filed: columns.filingDate[i] ?? "",
    items: (columns.items[i] ?? "").split(",").filter(Boolean),
    accession: columns.accessionNumber[i] ?? "",
    document: columns.primaryDocument[i] ?? "",
  }));
}
export function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

const EVENTS: {
  id: string;
  label: string;
  rule: string;
  severity: CheckSeverity;
  match: (row: FilingRow) => boolean;
}[] = [
  {
    id: "non_reliance",
    label: "Past financial statements withdrawn",
    rule: "An 8-K under Item 4.02: the company says earlier statements should no longer be relied on.",
    severity: "high",
    match: (r) => r.form === "8-K" && r.items.includes("4.02"),
  },
  {
    id: "auditor_change",
    label: "Auditor changed",
    rule: "An 8-K under Item 4.01. Changes are often routine; read the filing for the reason.",
    severity: "medium",
    match: (r) => r.form === "8-K" && r.items.includes("4.01"),
  },
  {
    id: "late_filing",
    label: "Late annual or quarterly report",
    rule: "A Form NT 10-K or NT 10-Q: the company told the SEC it would miss a deadline.",
    severity: "medium",
    match: (r) => r.form === "NT 10-K" || r.form === "NT 10-Q",
  },
  {
    id: "amended_annual",
    label: "Annual report amended",
    rule: "A Form 10-K/A. Most only add Part III, so this is shown for context and never raises the level.",
    severity: "low",
    match: (r) => r.form === "10-K/A",
  },
];

/**
 * `coveredFrom` is the oldest date the supplied rows are known to be complete from. A clear result is only
 * claimed from that date, and never for companies that do not file 10-K or 10-Q reports.
 */
export function eventChecks(
  rows: FilingRow[],
  asOf: string,
  coveredFrom: string,
): AccountingCheck[] {
  if (!isIsoDate(asOf)) throw new Error("Use a valid YYYY-MM-DD as-of date.");
  const start = addMonths(asOf, -EVENT_WINDOW_MONTHS);
  const since = coveredFrom > start ? coveredFrom : start;
  const visible = rows.filter((r) => r.filed > start && r.filed <= asOf);
  const domestic = visible.some((r) => /^(NT )?10-[KQ]/.test(r.form));
  return EVENTS.map(({ id, label, rule, severity, match }) => {
    const hits = visible.filter(match).sort((a, b) => b.filed.localeCompare(a.filed));
    const base = { id, group: "filings" as const, label, rule, severity };
    if (!hits.length && !domestic)
      return {
        ...base,
        status: "unavailable",
        detail: "This company has not filed a 10-K or 10-Q in this period.",
        evidence: [],
      };
    return {
      ...base,
      status: hits.length ? "flagged" : "clear",
      detail: hits.length
        ? `${hits.length} filing${hits.length === 1 ? "" : "s"} since ${since}.`
        : `None since ${since}.`,
      evidence: hits.slice(0, 6).map((r) => ({
        label: `${r.form} filed ${r.filed}`,
        accession: r.accession,
        ...(r.document ? { document: r.document } : {}),
      })),
    };
  });
}
