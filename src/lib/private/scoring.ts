import { pyRound } from "../engine/scoring";
import type { PrivateFlag, PrivateScore } from "./types";
import { CACHE_MS } from "./types";
import { applyCoverage } from '../coverage';
export function privateScore(flags: PrivateFlag[], weights: Record<string, number>): PrivateScore {
  const by: Record<string, number> = Object.fromEntries(Object.keys(weights).map((k) => [k, 100]));
  const penalties = { high: 24, medium: 12, low: 4, positive: -6 };
  for (const flag of flags) {
    if (!(flag.category in weights)) continue;
    let penalty = penalties[flag.severity];
    if (flag.verified === false && penalty > 0) penalty = Math.floor(penalty / 2);
    by[flag.category] = (by[flag.category] ?? 100) - penalty;
  }
  for (const key of Object.keys(by)) by[key] = Math.min(100, Math.max(0, by[key] ?? 100));
  const assessed = new Set(flags.filter(f => f.severity !== 'positive' || f.verified !== false).map(f => f.category));
  const covered = applyCoverage(by, weights, assessed);
  const overall = pyRound(covered.raw);
  return {
    overall,
    grade:
      !covered.coverage.assessed ? '—' : overall >= 85 ? "A" : overall >= 75 ? "B" : overall >= 65 ? "C" : overall >= 50 ? "D" : "E",
    weights,
    by_category: covered.by_category,
    coverage: covered.coverage,
  };
}
export function isFresh(updated: string, now = Date.now()) {
  return now - Date.parse(updated) < CACHE_MS;
}
