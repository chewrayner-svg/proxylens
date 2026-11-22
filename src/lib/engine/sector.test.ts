import { describe, expect, it } from "vitest";
import { sectorForSic, parseSic, sectorPercentile } from "./sector";

describe("sectorForSic", () => {
  it.each([
    [3571, "tech"], [3674, "tech"], [7372, "tech"], [7370, "tech"], [7374, "tech"],
    [3711, "industrial"], [2834, "industrial"],
    [6021, "financials"], [6331, "financials"], [6799, "financials"],
    [6798, "default"], [5812, "default"],
  ] as const)("maps SIC %s to %s", (sic, sector) => {
    expect(sectorForSic(sic)).toBe(sector);
  });
  it("treats unknown codes as default", () => {
    expect(sectorForSic(null)).toBe("default");
    expect(sectorForSic(parseSic(""))).toBe("default");
    expect(parseSic("3674")).toBe(3674);
  });
});

describe("sector percentile", () => {
  it("ranks within sector only with at least 5 peers", () => {
    const tech = Array.from({ length: 5 }, (_, i) => ({ overall: 80 + i, sector: "tech" as const }));
    const all = [...tech, { overall: 50, sector: "industrial" as const }];
    expect(sectorPercentile({ overall: 84, sector: "tech" }, all).label).toMatch(/^within Technology/);
    expect(sectorPercentile({ overall: 84, sector: "tech" }, all).rank).toBe(90);
    expect(sectorPercentile({ overall: 50, sector: "industrial" }, all).label).toContain("fewer than 5 in sector");
  });
});
