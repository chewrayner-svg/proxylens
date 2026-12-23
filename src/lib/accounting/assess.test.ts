import { describe, expect, it } from "vitest";
import { accountingLevel, assessAccounting } from "./assess";
import { addMonths, eventChecks, type FilingRow } from "./events";
import { beneishMScore, numberChecks, type AccountingCheck } from "./metrics";
import { selectAnnualFacts, type CompanyFacts, type XbrlValue } from "./xbrl";

type Input = Partial<Record<string, number>>;
const TAGS: Record<string, [string, boolean]> = {
  revenue: ["Revenues", true],
  receivables: ["AccountsReceivableNetCurrent", false],
  netIncome: ["NetIncomeLoss", true],
  cfo: ["NetCashProvidedByUsedInOperatingActivities", true],
  cost: ["CostOfRevenue", true],
  inventory: ["InventoryNet", false],
  assets: ["Assets", false],
  currentAssets: ["AssetsCurrent", false],
  currentLiabilities: ["LiabilitiesCurrent", false],
  ppe: ["PropertyPlantAndEquipmentNet", false],
  depreciation: ["Depreciation", true],
  sga: ["SellingGeneralAndAdministrativeExpense", true],
  debt: ["LongTermDebt", false],
};
const STEADY: Input = {
  revenue: 1000,
  receivables: 100,
  netIncome: 80,
  cfo: 80,
  cost: 600,
  inventory: 100,
  assets: 1000,
  currentAssets: 400,
  currentLiabilities: 200,
  ppe: 300,
  depreciation: 30,
  sga: 200,
  debt: 100,
};
function company(years: Record<number, Input>): CompanyFacts {
  const tags: Record<string, { units: Record<string, XbrlValue[]> }> = {};
  for (const [year, input] of Object.entries(years))
    for (const [name, val] of Object.entries(input)) {
      const tag = TAGS[name];
      if (!tag || val === undefined) continue;
      (tags[tag[0]] ??= { units: { USD: [] } }).units["USD"]?.push({
        ...(tag[1] ? { start: `${year}-01-01` } : {}),
        end: `${year}-12-31`,
        val,
        accn: `acc-${year}`,
        fy: Number(year),
        fp: "FY",
        form: "10-K",
        filed: `${Number(year) + 1}-02-15`,
      });
    }
  return { cik: 1, entityName: "Test Co", facts: { "us-gaap": tags } };
}
const annual = (current: Input, prior: Input = {}) =>
  selectAnnualFacts(
    company({ 2021: { ...STEADY, ...prior }, 2022: { ...STEADY, ...current } }),
    3571,
  );
const status = (checks: AccountingCheck[], id: string) => checks.find((c) => c.id === id)?.status;
const filing = (form: string, filed: string, items: string[] = []): FilingRow => ({
  form,
  filed,
  items,
  accession: `a-${filed}`,
  document: "d.htm",
});

describe("accounting number checks", () => {
  it("scores an unchanged company at the published Beneish baseline of -2.48", () => {
    const [current, prior] = annual({}).years;
    if (!current || !prior) throw new Error("Missing years");
    expect(beneishMScore(current, prior)).toEqual({ score: expect.closeTo(-2.48, 6), neutral: [] });
    expect(numberChecks(annual({}), false).map((c) => c.status)).toEqual(Array(5).fill("clear"));
  });
  it("applies each Beneish coefficient to the right index", () => {
    const [current, prior] = annual({ receivables: 200, netIncome: 180 }).years;
    if (!current || !prior) throw new Error("Missing years");
    // Receivables-to-sales doubles (+0.92) and accruals are 10% of assets (+0.4679).
    expect(beneishMScore(current, prior)?.score).toBeCloseTo(-2.48 + 0.92 + 0.4679, 6);
  });
  it("sets a few undisclosed inputs to neutral and says so, but refuses when too many are missing", () => {
    const some = selectAnnualFacts(
      company({
        2021: { ...STEADY, debt: undefined } as Input,
        2022: { ...STEADY, debt: undefined } as Input,
      }),
      3571,
    );
    expect(numberChecks(some, false)[0]?.detail).toContain("leverage");
    const few: Input = {
      revenue: 1000,
      receivables: 100,
      netIncome: 80,
      cfo: 80,
      cost: 600,
      assets: 1000,
    };
    const bare = selectAnnualFacts(company({ 2021: few, 2022: few }), 3571);
    expect(status(numberChecks(bare, false), "beneish")).toBe("unavailable");
  });
  it("flags profit without cash, and growth in receivables or inventory beyond sales", () => {
    const checks = numberChecks(
      annual({ netIncome: 90, cfo: -20, receivables: 130, inventory: 121 }),
      false,
    );
    expect(status(checks, "negative_cash")).toBe("flagged");
    expect(status(checks, "accruals")).toBe("flagged");
    expect(status(checks, "receivables")).toBe("flagged");
    expect(status(checks, "inventory")).toBe("flagged");
    expect(status(numberChecks(annual({ inventory: 120 }), false), "inventory")).toBe("clear");
  });
  it("ignores fast growth in an immaterial balance", () => {
    expect(
      status(numberChecks(annual({ inventory: 40 }, { inventory: 10 }), false), "inventory"),
    ).toBe("clear");
  });
  it("never reads financial companies or a gap year", () => {
    expect(numberChecks(annual({}), true).every((c) => c.status === "not_applicable")).toBe(true);
    const gap = selectAnnualFacts(company({ 2020: STEADY, 2022: STEADY }), 3571);
    expect(numberChecks(gap, false).every((c) => c.status === "unavailable")).toBe(true);
  });
});

describe("accounting filing checks", () => {
  const rows = [
    filing("10-K", "2023-02-15"),
    filing("8-K", "2023-03-15", ["4.01", "9.01"]),
    filing("8-K", "2024-10-30", ["4.01"]),
    filing("NT 10-K", "2024-08-30"),
    filing("8-K", "2018-11-15", ["2.02", "4.02"]),
    filing("8-K", "2023-05-01", ["14.01"]),
  ];
  it("uses only filings inside the window and on or before the as-of date", () => {
    const checks = eventChecks(rows, "2024-08-29", "2006-01-01");
    expect(checks.map((c) => [c.id, c.status])).toEqual([
      ["non_reliance", "clear"],
      ["auditor_change", "flagged"],
      ["late_filing", "clear"],
      ["amended_annual", "clear"],
    ]);
    expect(checks[1]?.evidence.map((e) => e.label)).toEqual(["8-K filed 2023-03-15"]);
    expect(status(eventChecks(rows, "2024-08-30", "2006-01-01"), "late_filing")).toBe("flagged");
  });
  it("claims a clear result only for the period it has seen", () => {
    expect(eventChecks(rows, "2024-08-29", "2024-01-10")[0]?.detail).toBe("None since 2024-01-10.");
  });
  it("does not clear companies that never file 10-K or 10-Q reports", () => {
    const foreign = eventChecks([filing("20-F", "2024-03-01")], "2024-08-29", "2006-01-01");
    expect(foreign.every((c) => c.status === "unavailable")).toBe(true);
  });
  it("keeps month arithmetic inside the target month", () => {
    expect(addMonths("2024-02-29", -12)).toBe("2023-02-28");
    expect(addMonths("2024-12-31", 2)).toBe("2025-02-28");
  });
});

describe("accounting level", () => {
  const base = {
    cik: "1",
    company: "Test Co",
    sic: 3571,
    filingsCoveredFrom: "2006-01-01",
    asOf: "2023-06-01",
  };
  const steady = company({ 2021: STEADY, 2022: STEADY });
  it("moves from clear to watch to elevated by published counts", () => {
    const quiet = [filing("10-K", "2023-02-15")];
    expect(assessAccounting({ ...base, facts: steady, filings: quiet }).level).toBe("clear");
    expect(
      assessAccounting({
        ...base,
        facts: steady,
        filings: [...quiet, filing("NT 10-Q", "2023-05-11")],
      }).level,
    ).toBe("watch");
    expect(
      assessAccounting({
        ...base,
        facts: steady,
        filings: [...quiet, filing("8-K", "2023-05-11", ["4.02"])],
      }).level,
    ).toBe("elevated");
  });
  it("never raises the level for an amended annual report alone", () => {
    const result = assessAccounting({
      ...base,
      facts: steady,
      filings: [filing("10-K", "2023-02-15"), filing("10-K/A", "2023-04-15")],
    });
    expect(result).toMatchObject({ level: "clear", raised: 0 });
  });
  it("does not judge a company on stale numbers or no evidence", () => {
    const stale = assessAccounting({ ...base, asOf: "2026-06-01", facts: steady, filings: [] });
    expect(stale).toMatchObject({ level: "not_assessed", completed: 0, fiscalYearEnd: null });
    expect(accountingLevel([])).toBe("not_assessed");
  });
  it("cannot see facts filed after the as-of date", () => {
    const early = assessAccounting({
      ...base,
      asOf: "2023-02-14",
      facts: steady,
      filings: [filing("10-Q", "2022-11-01")],
    });
    expect(early.fiscalYearEnd).toBeNull();
  });
});
