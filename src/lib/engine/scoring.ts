// Citation verification retains the reference engine; public scoring uses the published v2 rules.
export const SCORING_VERSION = 3;
export const OUTCOMES_CATEGORY = "Outcomes & board effectiveness";
export const RISK_CATEGORY = "Risk oversight";
export const SAFETY_CATEGORY = "Safety & operations";
export const CATEGORIES = ["Board", "Pay", "Control", "Key person", OUTCOMES_CATEGORY, "Conflicts", "Audit", "Responsiveness", RISK_CATEGORY, SAFETY_CATEGORY] as const;
export const SEVERITIES = ["high", "medium", "low", "positive"] as const;
export const PENALTY_POINTS = { high: 24, medium: 12, low: 4 } as const;
/** Combined default deductions for structural rules (finding + structural adjustment). Methodology text is generated from these. */
export const STRUCTURAL_PENALTIES = { independence: { medium: 22, high: 44 }, chair: { no_lead_director: 22, other: 12 }, key_person: { medium: 22, high: 44 }, succession: 10 } as const;
const w = (b: number, p: number, c: number, k: number, o: number, cf: number, a: number, r: number, ro: number, so: number): Record<string, number> =>
  ({ Board: b, Pay: p, Control: c, "Key person": k, [OUTCOMES_CATEGORY]: o, Conflicts: cf, Audit: a, Responsiveness: r, [RISK_CATEGORY]: ro, [SAFETY_CATEGORY]: so });
export const WEIGHTS: Record<string, number> = w(20, 15, 15, 15, 15, 10, 5, 5, 0, 0);
export const SECTOR_WEIGHTS = {
  default: w(20, 15, 15, 15, 15, 10, 5, 5, 0, 0),
  tech: w(20, 15, 15, 15, 15, 10, 5, 5, 0, 0),
  financials: w(15, 15, 10, 5, 15, 10, 10, 5, 15, 0),
  industrial: w(15, 15, 15, 10, 15, 10, 5, 5, 0, 10),
} satisfies Record<string, Record<string, number>>;

export function norm(s: string): string {
  s = s.replace(/’/g, "'").replace(/‘/g, "'").replace(/“/g, '"').replace(/”/g, '"');
  s = s.replace(/—/g, "-").replace(/–/g, "-").replace(/\u00a0/g, " ");
  return s.toLowerCase().replace(/[^a-z0-9$%]+/g, " ").trim();
}

const CJK = /[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
/** Normalize PDF layout, not the wording of the evidence. */
export function normalizeQuote(s: string): string {
  return s.normalize("NFKC")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
    .replace(/\s+/gu, " ")
    .replace(/([\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef])\s+/gu, "$1")
    .replace(/\s+([\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef])/gu, "$1")
    .trim();
}

export function verifyQuote(quote: string, claimed: number, pagesNorm: string[]): [boolean, number] {
  // Preserve established English behavior; never discard non-Latin evidence.
  const multilingual = CJK.test(quote) || /[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\s]/u.test(quote);
  const normalize = multilingual ? normalizeQuote : (s: string) => norm(normalizeQuote(s));
  const q = normalize(quote);
  if (q.length < (CJK.test(quote) ? 2 : 12)) return [false, claimed];
  const pages = pagesNorm.map(normalize);
  const idx = claimed - 1;
  if (idx >= 0 && pages[idx]?.includes(q)) return [true, claimed];
  for (let i = 0; i < pages.length; i++) if (pages[i]?.includes(q)) return [true, i + 1];
  if (idx >= 0 && idx < pages.length - 1 && normalize(pages[idx] + " " + pages[idx + 1]).includes(q)) return [true, claimed];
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
  const strengths = new Set<string>();
  for (const f of result.flags) {
    if (!CATEGORIES.some((category) => category === f.category)) continue;
    if (f.severity === "positive") {
      if (f.verified) strengths.add(f.category);
      continue;
    }
    let p = (PENALTY_POINTS as Record<string, number>)[f.severity] ?? 0;
    if (!f.verified && p > 0) p = Math.floor(p / 2);
    by[f.category] = (by[f.category] ?? 100) - p;
  }
  const dirs = result.board.directors;
  const indep = dirs.filter((d) => d.independent).length;
  const pct = dirs.length ? pyRound((100 * indep) / dirs.length) : 0;
  if (dirs.length && pct < 50) by["Board"] = (by["Board"] ?? 100) - 20;
  else if (dirs.length && pct < 67) by["Board"] = (by["Board"] ?? 100) - 10;
  if (result.board.ceo_is_chair && !result.board.has_lead_independent_director) by["Board"] = (by["Board"] ?? 100) - 10;
  let kp = { high: 10, medium: 5, low: 0 }[result.key_person.dependency_level];
  if (kp && !result.key_person.succession_plan_disclosed) kp += 5;
  by["Key person"] = (by["Key person"] ?? 100) - kp * 2;
  const byCat: Record<string, number> = {};
  for (const c of CATEGORIES) if ((WEIGHTS[c] ?? 0) > 0) byCat[c] = Math.max(0, Math.min(100, (by[c] ?? 100) + (strengths.has(c) ? 6 : 0)));
  const wsum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  const total = pyRound(Object.entries(WEIGHTS).reduce((a, [c, w]) => a + (byCat[c] ?? 0) * w, 0) / wsum);
  const grade = gradeForScore(total);
  return { overall: total, grade, weights: WEIGHTS, by_category: byCat, board_independence_pct: pct, directors_total: dirs.length, directors_independent: indep };
}

export function gradeForScore(total: number) {
  return total >= 90 ? "A" : total >= 80 ? "B" : total >= 70 ? "C" : total >= 60 ? "D" : "E";
}

/** Midrank percentile: tied scores have the same position; no company-specific adjustments. */
export function percentileRank(value: number, scores: number[]) {
  if (!scores.length) return null;
  const below = scores.filter((s) => s < value).length;
  const equal = scores.filter((s) => s === value).length;
  return pyRound(100 * (below + equal / 2) / scores.length);
}
