// Pure, deterministic parts of app/analyzer.py (citation verification + score), ported 1:1.
export const CATEGORIES = ["Board", "Pay", "Control", "Conflicts", "Audit", "Key person", "Responsiveness"] as const;
export const SEVERITIES = ["high", "medium", "low", "positive"] as const;
const PENALTY: Record<string, number> = { high: 24, medium: 12, low: 4, positive: -6 };
export const WEIGHTS: Record<string, number> = { Board: 25, Pay: 20, Control: 15, "Key person": 15, Conflicts: 10, Audit: 10, Responsiveness: 5 };

export function norm(s: string): string {
  s = s.replace(/’/g, "'").replace(/‘/g, "'").replace(/“/g, '"').replace(/”/g, '"');
  s = s.replace(/—/g, "-").replace(/–/g, "-").replace(/\u00a0/g, " ");
  return s.toLowerCase().replace(/[^a-z0-9$%]+/g, " ").trim();
}

export function verifyQuote(quote: string, claimed: number, pagesNorm: string[]): [boolean, number] {
  const q = norm(quote);
  if (q.length < 12) return [false, claimed];
  const idx = claimed - 1;
  if (idx >= 0 && idx < pagesNorm.length && pagesNorm[idx]!.includes(q)) return [true, claimed];
  for (let i = 0; i < pagesNorm.length; i++) if (pagesNorm[i]!.includes(q)) return [true, i + 1];
  if (idx >= 0 && idx < pagesNorm.length - 1 && (pagesNorm[idx] + " " + pagesNorm[idx + 1]).includes(q)) return [true, claimed];
  return [false, claimed];
}

// Python round() is banker's rounding; match it so scores are identical to the reference engine.
export function pyRound(x: number): number {
  const f = Math.floor(x), d = x - f;
  if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}

type ScoreInput = {
  flags: { category: string; severity: string; verified?: boolean }[];
  board: { ceo_is_chair: boolean; has_lead_independent_director: boolean; directors: { independent: boolean }[] };
  key_person: { dependency_level: "high" | "medium" | "low"; succession_plan_disclosed: boolean };
};

export function score(result: ScoreInput) {
  const by: Record<string, number> = Object.fromEntries(CATEGORIES.map((c) => [c, 100]));
  for (const f of result.flags) {
    let p = PENALTY[f.severity] ?? 0;
    if (!f.verified && p > 0) p = Math.floor(p / 2);
    by[f.category] = (by[f.category] ?? 100) - p;
  }
  const dirs = result.board.directors;
  const indep = dirs.filter((d) => d.independent).length;
  const pct = dirs.length ? pyRound((100 * indep) / dirs.length) : 0;
  if (dirs.length && pct < 50) by["Board"]! -= 20;
  else if (dirs.length && pct < 67) by["Board"]! -= 10;
  if (result.board.ceo_is_chair && !result.board.has_lead_independent_director) by["Board"]! -= 10;
  let kp = { high: 10, medium: 5, low: 0 }[result.key_person.dependency_level];
  if (kp && !result.key_person.succession_plan_disclosed) kp += 5;
  by["Key person"]! -= kp * 2;
  const byCat: Record<string, number> = {};
  for (const c of CATEGORIES) byCat[c] = Math.max(0, Math.min(100, by[c]!));
  const wsum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  const total = pyRound(Object.entries(WEIGHTS).reduce((a, [c, w]) => a + byCat[c]! * w, 0) / wsum);
  const grade = total >= 85 ? "A" : total >= 75 ? "B" : total >= 65 ? "C" : total >= 50 ? "D" : "E";
  return { overall: total, grade, weights: WEIGHTS, by_category: byCat, board_independence_pct: pct, directors_total: dirs.length, directors_independent: indep };
}
