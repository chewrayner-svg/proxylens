import { describe, expect, it } from "vitest";
import { fisherExact, seededShuffle, summarise, type SampleRow } from "./backtest";

const row = (patch: Partial<SampleRow>): SampleRow => ({
  cik: "1",
  company: "Test Co",
  asOf: "2020-01-01",
  path: "edgar/data/1/0000000001-20-000001.txt",
  level: "clear",
  flagged: [],
  clear: ["beneish"],
  withdrawn: null,
  bankrupt: null,
  ...patch,
});

describe("accounting backtest statistics", () => {
  it("reproduces the same shuffle for a seed without losing items", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    const once = seededShuffle(items, 7);
    expect(seededShuffle(items, 7)).toEqual(once);
    expect(seededShuffle(items, 8)).not.toEqual(once);
    expect([...once].sort((a, b) => a - b)).toEqual(items);
  });
  it("matches Fisher's published tea-tasting result", () => {
    expect(fisherExact({ companies: 4, failed: 3 }, { companies: 4, failed: 1 })).toBeCloseTo(
      0.4857,
      4,
    );
    expect(fisherExact({ companies: 0, failed: 0 }, { companies: 4, failed: 1 })).toBe(1);
  });
  it("counts a company once when it both withdrew statements and went bankrupt", () => {
    const summary = summarise([
      row({
        level: "elevated",
        flagged: ["beneish"],
        clear: [],
        withdrawn: "2020-05-01",
        bankrupt: "2020-09-01",
      }),
      row({}),
      row({ level: "not_assessed", clear: [] }),
    ]);
    expect(summary).toMatchObject({ companies: 3, failed: 1, withdrawn: 1, bankrupt: 1 });
    expect(summary.levels.elevated).toEqual({ companies: 1, failed: 1 });
    expect(summary.checks).toEqual([
      {
        id: "beneish",
        flagged: { companies: 1, failed: 1 },
        clear: { companies: 1, failed: 0 },
        p: 1,
      },
    ]);
  });
});
