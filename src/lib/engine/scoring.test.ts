import { describe, expect, it } from "vitest";
import { score, verifyQuote, norm, normalizeQuote, WEIGHTS, SECTOR_WEIGHTS, gradeForScore, percentileRank } from "./scoring";

const clean = { board: { ceo_is_chair: false, has_lead_independent_director: true, directors: [{ independent: true }] }, key_person: { dependency_level: "low" as const, succession_plan_disclosed: true } };

describe("public scoring v2", () => {
  it("normalizes Chinese spaces, line breaks and full-width digits on both sides", () => {
    expect(verifyQuote("许可期间，商标使用费为1.5%", 1, ["许可期\n间， 商标 使用费为 １．５％"])).toEqual([true, 1]);
    expect(verifyQuote("许可期 间， 商标使用费为 １．５％", 1, ["许可期间，商标使用费为1.5%"])).toEqual([true, 1]);
  });
  it("removes whitespace beside all five CJK ranges", () => {
    for (const c of ["、", "㐀", "中", "豈", "\uff00"]) expect(normalizeQuote(`a \n${c}\t b`)).toBe(`a${normalizeQuote(c)}b`);
    // NFKC runs first: punctuation converted to ASCII no longer belongs to CJK.
    expect(normalizeQuote("a ， b")).toBe("a , b");
  });
  it("matches Chinese page boundaries but rejects changed words and numbers", () => {
    expect(verifyQuote("董事会独立董事占比为42.86%", 1, ["董事会独立", "董事占比为４２．８６％"])).toEqual([true, 1]);
    expect(verifyQuote("商标使用费为1.6%", 1, ["商标使用费为 1.5%"])[0]).toBe(false);
    expect(verifyQuote("独立董事占比为42.86%", 1, ["非独立董事占比为50%"])[0]).toBe(false);
  });
  it("preserves English word boundaries", () => {
    expect(verifyQuote("The board has independent directors", 1, ["Theboard has independent directors"])[0]).toBe(false);
  });
  it("caps strength recovery at +6 per area after penalties", () => {
    const flags = [{ category: "Board", severity: "high", verified: true }, ...Array.from({ length: 8 }, () => ({ category: "Board", severity: "positive", verified: true }))];
    expect(score({ ...clean, flags }).by_category["Board"]).toBe(82);
    expect(score({ ...clean, flags: flags.slice(1) }).by_category["Board"]).toBe(100);
    expect(score({ ...clean, flags: [...flags].reverse() })).toEqual(score({ ...clean, flags }));
  });
  it("uses ten areas with the two sector areas at 0 by default", () => {
    expect(WEIGHTS).toEqual({ Board: 20, Pay: 15, Control: 15, "Key person": 15, "Outcomes & board effectiveness": 15, Conflicts: 10, Audit: 5, Responsiveness: 5, "Risk oversight": 0, "Safety & operations": 0 });
    for (const w of Object.values(SECTOR_WEIGHTS)) expect(Object.values(w).reduce((a, b) => a + b, 0)).toBe(100);
    expect(SECTOR_WEIGHTS.financials).toEqual({ Board: 15, Pay: 15, Control: 10, "Key person": 5, "Outcomes & board effectiveness": 15, Conflicts: 10, Audit: 10, Responsiveness: 5, "Risk oversight": 15, "Safety & operations": 0 });
    expect(SECTOR_WEIGHTS.industrial).toEqual({ Board: 15, Pay: 15, Control: 15, "Key person": 10, "Outcomes & board effectiveness": 15, Conflicts: 10, Audit: 5, Responsiveness: 5, "Risk oversight": 0, "Safety & operations": 10 });
    expect(Object.keys(score({ ...clean, flags: [] }).by_category)).toHaveLength(8);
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
