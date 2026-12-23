import { describe, expect, it } from "vitest";
import type { SampleRow } from "./accounting/backtest";
import { hideCompany, pickCases, proxyDocument } from "./governance-backtest";

const row = (cik: string, asOf: string, withdrawn: string | null = null): SampleRow => ({
  cik,
  company: `Company ${cik}`,
  asOf,
  path: "",
  level: "clear",
  flagged: [],
  clear: [],
  withdrawn,
  bankrupt: null,
});

describe("governance backtest inputs", () => {
  it("keeps each failure with unused same-year controls, reproducibly", () => {
    const sample = [
      row("f1", "2019-04-01", "2020-01-01"),
      row("f2", "2019-05-01", "2020-01-01"),
      ...["a", "b", "c", "d"].map((c) => row(c, "2019-06-01")),
      row("other-year", "2018-06-01"),
    ];
    const picks = pickCases(sample, 2, 1);
    expect(picks.map((p) => p.failed)).toEqual([true, false, false, true, false, false]);
    expect(new Set(picks.map((p) => p.cik)).size).toBe(6);
    expect(picks.some((p) => p.cik === "other-year")).toBe(false);
    expect(pickCases(sample, 2, 1)).toEqual(picks);
  });
  it("extracts only the proxy document from a full submission", () => {
    const submission =
      "<DOCUMENT>\n<TYPE>DEF 14A\n<SEQUENCE>1\n<TEXT>\n<html>Proxy</html>\n</TEXT>\n</DOCUMENT>\n<DOCUMENT>\n<TYPE>GRAPHIC\n<TEXT>\nbegin 644\n</TEXT></DOCUMENT>";
    expect(proxyDocument(submission)?.trim()).toBe("<html>Proxy</html>");
    expect(proxyDocument("<DOCUMENT><TYPE>GRAPHIC<TEXT>x</TEXT>")).toBeNull();
  });
  it("hides the registered and short company names in any case, but not longer words", () => {
    expect(
      hideCompany(
        ["ACME WIDGETS, INC. (Acme  Widgets) sells acme widgetsmith tools."],
        "Acme Widgets Inc.",
      ),
    ).toEqual(["the Company (the Company) sells acme widgetsmith tools."]);
  });
});
