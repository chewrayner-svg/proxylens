/** Pure statistics for the random-sample accounting backtest (scripts/backtest-accounting.ts). */
import type { AccountingLevel } from "./assess";

export type SampleRow = {
  cik: string;
  company: string;
  asOf: string;
  /** EDGAR path of the proxy statement whose filing date is asOf. */
  path: string;
  level: AccountingLevel;
  flagged: string[];
  clear: string[];
  /** First 8-K Item 4.02 (statements withdrawn) and Item 1.03 (bankruptcy) in the 24 months after asOf. */
  withdrawn: string | null;
  bankrupt: string | null;
};
export type Split = { companies: number; failed: number };
export type SampleSummary = {
  companies: number;
  withdrawn: number;
  bankrupt: number;
  failed: number;
  levels: Record<AccountingLevel, Split>;
  checks: { id: string; flagged: Split; clear: Split; p: number }[];
  elevatedVersusClear: number;
};

/** Deterministic Fisher-Yates over a mulberry32 stream, so a seed always reproduces the same sample. */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Two-sided Fisher exact test: the chance of a split at least this uneven if the check carried no signal. */
export function fisherExact(a: Split, b: Split): number {
  const n = a.companies + b.companies;
  const failed = a.failed + b.failed;
  if (!a.companies || !b.companies) return 1;
  const logs = [0];
  for (let i = 1; i <= n; i++) logs.push((logs[i - 1] ?? 0) + Math.log(i));
  const choose = (x: number, y: number) => (logs[x] ?? 0) - (logs[y] ?? 0) - (logs[x - y] ?? 0);
  const chance = (k: number) =>
    Math.exp(choose(a.companies, k) + choose(b.companies, failed - k) - choose(n, failed));
  const observed = chance(a.failed);
  let total = 0;
  for (let k = Math.max(0, failed - b.companies); k <= Math.min(failed, a.companies); k++) {
    const p = chance(k);
    if (p <= observed * (1 + 1e-9)) total += p;
  }
  return Math.min(1, total);
}

const hasFailed = (r: SampleRow) => r.withdrawn !== null || r.bankrupt !== null;
const split = (rows: SampleRow[]): Split => ({
  companies: rows.length,
  failed: rows.filter(hasFailed).length,
});
export function summarise(rows: SampleRow[]): SampleSummary {
  const level = (l: AccountingLevel) => split(rows.filter((r) => r.level === l));
  const levels = {
    elevated: level("elevated"),
    watch: level("watch"),
    clear: level("clear"),
    not_assessed: level("not_assessed"),
  };
  const ids = [...new Set(rows.flatMap((r) => [...r.flagged, ...r.clear]))].sort();
  return {
    ...split(rows),
    withdrawn: rows.filter((r) => r.withdrawn !== null).length,
    bankrupt: rows.filter((r) => r.bankrupt !== null).length,
    levels,
    checks: ids.map((id) => {
      const flagged = split(rows.filter((r) => r.flagged.includes(id)));
      const clear = split(rows.filter((r) => r.clear.includes(id)));
      return { id, flagged, clear, p: fisherExact(flagged, clear) };
    }),
    elevatedVersusClear: fisherExact(levels.elevated, levels.clear),
  };
}
