import { describe, expect, it } from "vitest";
import { score, verifyQuote, norm, WEIGHTS, gradeForScore, percentileRank } from "./scoring";

const clean = { board: { ceo_is_chair: false, has_lead_independent_director: true, directors: [{ independent: true }] }, key_person: { dependency_level: "low" as const, succession_plan_disclosed: true } };

describe("public scoring v2", () => {
  it("caps strength recovery at +6 per area after penalties", () => {
    const flags = [{ category: "Board", severity: "high", verified: true }, ...Array.from({ length: 8 }, () => ({ category: "Board", severity: "positive", verified: true }))];
    expect(score({ ...clean, flags }).by_category["Board"]).toBe(82);
    expect(score({ ...clean, flags: flags.slice(1) }).by_category["Board"]).toBe(100);
    expect(score({ ...clean, flags: [...flags].reverse() })).toEqual(score({ ...clean, flags }));
  });
  it("uses the exact eight weights", () => {
    expect(WEIGHTS).toEqual({ Board: 20, Pay: 15, Control: 15, "Key person": 15, "Outcomes & board effectiveness": 15, Conflicts: 10, Audit: 5, Responsiveness: 5 });
    expect(score({ ...clean, flags: [{ category: "Outcomes & board effectiveness", severity: "high", verified: true }] }).overall).toBe(96);
  });
  it.each([[90, "A"], [89, "B"], [80, "B"], [79, "C"], [70, "C"], [69, "D"], [60, "D"], [59, "E"]])("grades %s as %s", (value, grade) => {
    expect(gradeForScore(Number(value))).toBe(grade);
  });
  it("uses tied midrank percentiles across the whole cohort", () => {
    expect(percentileRank(90, [60, 80, 90, 90])).toBe(75);
    expect(percentileRank(60, [60, 80, 90, 90])).toBe(12);
    expect(percentileRank(90, [])).toBeNull();
  });
  it("does not credit unverified strengths", () => {
    expect(score({ ...clean, flags: [{ category: "Board", severity: "high", verified: true }, { category: "Board", severity: "positive", verified: false }] }).by_category["Board"]).toBe(76);
  });
  it("verifies quotes across smart punctuation and page breaks", () => {
    const pages = ["The Board’s view is — clear", "and the rest follows here today"].map(norm);
    expect(verifyQuote("The Board's view is - clear", 2, pages)).toEqual([true, 1]);
    expect(verifyQuote("view is clear and the rest", 1, pages)).toEqual([true, 1]);
    expect(verifyQuote("nothing like this exists anywhere", 1, pages)).toEqual([false, 1]);
  });
});
