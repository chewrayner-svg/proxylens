import { describe, it, expect } from "vitest";
import { splitFiling, mergeFactRuns } from "./facts.server";
const filing = { company: "C", ticker: "C", cik: "", form: "DEF 14A", filing_date: "2026-01-01", url: "u", pages: Array.from({ length: 30 }, (_, i) => `page ${i + 1} text`) };
describe("parallel fact parts", () => {
  it("splits into 3 slices that keep page numbers aligned and cover every page once", () => {
    const parts = splitFiling(filing, 3);
    expect(parts).toHaveLength(3);
    for (let i = 0; i < 30; i++) expect(parts.filter((p) => p.pages[i]).length).toBe(1);
    expect(parts[1]?.pages[10]).toBe("page 11 text");
  });
  it("keeps one row per fact, preferring a verified non-null value", () => {
    const pages = ["The board has a lead independent director.", "other"];
    const empty = { directors: [], transaction_ids: [], resolutions: [] };
    const merged = mergeFactRuns([
      { ...empty, facts: [{ field: "lead_independent_director", subject: "", value_json: "null", evidence_quote: "", page: 0 }] },
      { ...empty, facts: [{ field: "lead_independent_director", subject: "", value_json: "true", evidence_quote: "has a lead independent director", page: 1 }] },
    ], pages);
    expect(merged.facts).toHaveLength(1);
    expect(merged.facts[0]?.value_json).toBe("true");
  });
});
