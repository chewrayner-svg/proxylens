/** Deterministic accounting-quality checks on two consecutive reported years. No models, no governance scoring. */
import type { AnnualFacts, AnnualMetric, MetricName } from "./xbrl";

export type CheckSeverity = "high" | "medium" | "low";
export type CheckStatus = "flagged" | "clear" | "unavailable" | "not_applicable";
export type CheckEvidence = { label: string; accession: string; document?: string };
export type AccountingCheck = {
  id: string;
  group: "numbers" | "filings";
  label: string;
  rule: string;
  status: CheckStatus;
  severity: CheckSeverity;
  detail: string;
  evidence: CheckEvidence[];
};
type Year = AnnualFacts["years"][number];

/** Fixed before the backtest was run. Changing one means rerunning scripts/backtest-accounting.ts. */
export const THRESHOLDS = {
  beneish: -1.78,
  accrualsPct: 10,
  growthGapPoints: 20,
  minimumShareOfRevenuePct: 5,
  maximumNeutralInputs: 2,
} as const;

const value = (year: Year, name: MetricName) => year.metrics[name]?.value ?? null;
const ratio = (a: number | null, b: number | null) =>
  a === null || b === null || b === 0 ? null : a / b;
const index = (current: number | null, prior: number | null) =>
  current === null || prior === null || prior <= 0 || current < 0 ? null : current / prior;

/** Newest reported year plus the year ending 12 months before it, or null when either is missing. */
export function latestPair(facts: AnnualFacts): [Year, Year] | null {
  const [current, prior] = facts.years;
  if (!current || !prior) return null;
  const days = (Date.parse(current.periodEnd) - Date.parse(prior.periodEnd)) / 86400000;
  return days >= 350 && days <= 380 ? [current, prior] : null;
}

export type Beneish = { score: number; neutral: string[] };
/** Beneish (1999) eight-variable M-score. The minor indices fall back to a neutral 1 when undisclosed. */
export function beneishMScore(current: Year, prior: Year): Beneish | null {
  const both = (f: (y: Year) => number | null) => [f(current), f(prior)] as const;
  const revenue = both((y) => value(y, "revenue"));
  if (revenue[0] === null || revenue[1] === null || revenue[0] <= 0 || revenue[1] <= 0) return null;
  const receivables = both((y) => ratio(value(y, "receivables"), value(y, "revenue")));
  const margin = both((y) => {
    const cost = value(y, "costOfRevenue");
    return cost === null ? null : ratio((value(y, "revenue") ?? 0) - cost, value(y, "revenue"));
  });
  const assets = value(current, "totalAssets");
  const income = value(current, "netIncome");
  const cash = value(current, "cfo");
  const dsri = index(...receivables);
  const gmi = margin[0] !== null && margin[0] > 0 ? index(margin[1], margin[0]) : null;
  if (dsri === null || gmi === null || assets === null || assets <= 0) return null;
  if (income === null || cash === null) return null;

  const quality = both((y) => {
    const [ca, ppe] = [value(y, "currentAssets"), value(y, "ppe")];
    const share = ca === null || ppe === null ? null : ratio(ca + ppe, value(y, "totalAssets"));
    return share === null ? null : 1 - share;
  });
  const depreciation = both((y) => {
    const [dep, ppe] = [value(y, "depreciation"), value(y, "ppe")];
    return dep === null || ppe === null ? null : ratio(dep, dep + ppe);
  });
  const overhead = both((y) => ratio(value(y, "sga"), value(y, "revenue")));
  const leverage = both((y) => {
    const [debt, liabilities] = [value(y, "longTermDebt"), value(y, "currentLiabilities")];
    return debt === null || liabilities === null
      ? null
      : ratio(debt + liabilities, value(y, "totalAssets"));
  });
  const neutral: string[] = [];
  const orNeutral = (name: string, x: number | null) => {
    if (x === null) neutral.push(name);
    return x ?? 1;
  };
  const aqi = orNeutral("asset quality", index(...quality));
  const depi = orNeutral("depreciation", index(depreciation[1], depreciation[0]));
  const sgai = orNeutral("overheads", index(...overhead));
  const lvgi = orNeutral("leverage", index(...leverage));
  if (neutral.length > THRESHOLDS.maximumNeutralInputs) return null;
  const score =
    -4.84 +
    0.92 * dsri +
    0.528 * gmi +
    0.404 * aqi +
    0.892 * (revenue[0] / revenue[1]) +
    0.115 * depi -
    0.172 * sgai +
    4.679 * ((income - cash) / assets) -
    0.327 * lvgi;
  return Number.isFinite(score) ? { score, neutral } : null;
}

const pct = (x: number) => `${x < 0 ? "−" : ""}${Math.abs(x).toFixed(0)}%`;
export function usd(x: number): string {
  const [size, unit] = Math.abs(x) >= 1e9 ? [1e9, "bn"] : [1e6, "m"];
  return `${x < 0 ? "−" : ""}$${(Math.abs(x) / size).toFixed(1)}${unit}`;
}
function evidence(years: Year[], names: MetricName[]): CheckEvidence[] {
  const seen = new Map<string, CheckEvidence>();
  for (const year of years)
    for (const name of names) {
      const metric: AnnualMetric | null = year.metrics[name];
      if (metric && !seen.has(metric.accession))
        seen.set(metric.accession, {
          label: `${metric.form} filed ${metric.filed}`,
          accession: metric.accession,
        });
    }
  return [...seen.values()];
}

/** `financial` companies have no meaningful receivables, margin or accruals reading, so nothing is guessed. */
export function numberChecks(facts: AnnualFacts, financial: boolean): AccountingCheck[] {
  const pair = latestPair(facts);
  const make = (
    id: string,
    label: string,
    rule: string,
    names: MetricName[],
    run: (current: Year, prior: Year) => { flagged: boolean; detail: string } | null,
  ): AccountingCheck => {
    const base = { id, group: "numbers" as const, label, rule, severity: "medium" as const };
    if (financial)
      return {
        ...base,
        status: "not_applicable",
        detail: "Not meaningful for banks, insurers and other financial companies.",
        evidence: [],
      };
    const result = pair ? run(...pair) : null;
    if (!pair || !result)
      return {
        ...base,
        status: "unavailable",
        detail: pair
          ? "The company did not report every number this check needs."
          : "Two consecutive years of 10-K data are not available.",
        evidence: [],
      };
    return {
      ...base,
      status: result.flagged ? "flagged" : "clear",
      detail: result.detail,
      evidence: evidence(pair, names),
    };
  };
  const growthGap = (name: "receivables" | "inventory", noun: string) =>
    make(
      name,
      `${noun} growing faster than sales`,
      `${noun} growth exceeds revenue growth by more than ${THRESHOLDS.growthGapPoints} points, when the balance is at least ${THRESHOLDS.minimumShareOfRevenuePct}% of revenue.`,
      [name, "revenue"],
      (current, prior) => {
        const [now, before] = [value(current, name), value(prior, name)];
        const [sales, salesBefore] = [value(current, "revenue"), value(prior, "revenue")];
        if (now === null || before === null || sales === null || salesBefore === null) return null;
        if (before <= 0 || salesBefore <= 0 || sales <= 0) return null;
        const growth = 100 * (now / before - 1);
        const salesGrowth = 100 * (sales / salesBefore - 1);
        const material = (100 * now) / sales >= THRESHOLDS.minimumShareOfRevenuePct;
        return {
          flagged: material && growth > 0 && growth - salesGrowth > THRESHOLDS.growthGapPoints,
          detail: `${noun} changed ${pct(growth)} while revenue changed ${pct(salesGrowth)}.`,
        };
      },
    );

  return [
    make(
      "beneish",
      "Earnings-manipulation score",
      `Beneish M-score above ${THRESHOLDS.beneish} (Beneish, 1999). A statistical resemblance to past manipulators, not proof.`,
      ["revenue", "receivables", "costOfRevenue", "netIncome", "cfo", "totalAssets"],
      (current, prior) => {
        const m = beneishMScore(current, prior);
        if (!m) return null;
        const note = m.neutral.length
          ? ` Not disclosed, set to neutral: ${m.neutral.join(", ")}.`
          : "";
        return {
          flagged: m.score > THRESHOLDS.beneish,
          detail: `M-score ${(Math.round(m.score * 100) / 100 || 0).toFixed(2)}; the published cut-off is ${THRESHOLDS.beneish}.${note}`,
        };
      },
    ),
    make(
      "accruals",
      "Profit not backed by cash",
      `Net income minus operating cash flow exceeds ${THRESHOLDS.accrualsPct}% of average total assets.`,
      ["netIncome", "cfo", "totalAssets"],
      (current, prior) => {
        const [income, cash] = [value(current, "netIncome"), value(current, "cfo")];
        const [assets, before] = [value(current, "totalAssets"), value(prior, "totalAssets")];
        if (income === null || cash === null || assets === null || before === null) return null;
        if (assets + before <= 0) return null;
        const share = (100 * (income - cash)) / ((assets + before) / 2);
        return {
          flagged: share > THRESHOLDS.accrualsPct,
          detail: `Net income ${usd(income)}, operating cash flow ${usd(cash)}: a gap of ${pct(share)} of average assets.`,
        };
      },
    ),
    make(
      "negative_cash",
      "Reported profit, negative operating cash",
      "Net income is positive while operating cash flow is negative.",
      ["netIncome", "cfo"],
      (current) => {
        const [income, cash] = [value(current, "netIncome"), value(current, "cfo")];
        if (income === null || cash === null) return null;
        return {
          flagged: income > 0 && cash < 0,
          detail: `Net income ${usd(income)}, operating cash flow ${usd(cash)}.`,
        };
      },
    ),
    growthGap("receivables", "Receivables"),
    growthGap("inventory", "Inventory"),
  ];
}
