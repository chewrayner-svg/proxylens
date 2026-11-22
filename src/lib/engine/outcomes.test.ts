import { describe, expect, it } from "vitest";
import { outcomesFlags, verifyOutcomes } from "./outcomes";
import type { Outcomes } from "../report-types";

const evidence = { evidence_quote: "The company performance compared with its peer group", page: 1, verified: true };
const base: Outcomes = { tsr: null, activism: [], say_on_pay: null };
describe("uniform outcomes rules", () => {
  it.each([[50.59, 138.27, "high"], [100, 125, "medium"], [100, 100, "medium"], [126, 125, "positive"]])("classifies company %s versus peer %s as %s", (company, peer, severity) => {
    expect(outcomesFlags({ ...base, tsr: { ...evidence, company_tsr: Number(company), peer_group_tsr: Number(peer), period_years: 5, end_year: 2025, peer_group: "Peer index" } })[0]?.severity).toBe(severity);
  });
  it("scores disclosed activism once as medium", () => {
    const flags = outcomesFlags({ ...base, activism: [{ ...evidence, description: "Settlement adding four directors" }, { ...evidence, description: "Same campaign" }] });
    expect(flags).toHaveLength(1);
    expect(flags[0]?.severity).toBe("medium");
  });
  it.each([[69.9, "high"], [70, "medium"], [79.9, "medium"], [80, undefined]])("classifies %s percent support as %s", (support, severity) => {
    expect(outcomesFlags({ ...base, say_on_pay: { ...evidence, support_pct: Number(support), year: 2025 } })[0]?.severity).toBe(severity);
  });
  it("does not score unverified outcomes or missing data", () => {
    expect(outcomesFlags({ ...base, activism: [{ ...evidence, verified: false, description: "Unsubstantiated" }] })).toEqual([]);
    expect(outcomesFlags(base)).toEqual([]);
  });
  it("requires both exact TSR figures on the quote's corrected page", () => {
    const input: Outcomes = { ...base, tsr: { ...evidence, page: 2, company_tsr: 50.59, peer_group_tsr: 138.27, period_years: 5, end_year: 2025, peer_group: "Peer index" } };
    expect(verifyOutcomes(structuredClone(input), [evidence.evidence_quote + " 2025 50.59 138.27"]).tsr?.verified).toBe(true);
    expect(verifyOutcomes(structuredClone(input), [evidence.evidence_quote + " 2025 50.59 138.28"]).tsr?.verified).toBe(false);
  });
  it("does not treat a Schedule 13D ownership entry alone as an activist campaign", () => {
    const quote = "Based upon information reported in a Schedule 13D filed by the investment manager";
    const result = verifyOutcomes({ ...base, activism: [{ evidence_quote: quote, page: 1, description: "A holder only" }] }, [quote]);
    expect(result.activism).toEqual([]);
    expect(outcomesFlags(result)).toEqual([]);
  });
  it("retains verified agreement evidence describing four directors joining the board", () => {
    const quote = "pursuant to which four additional independent directors join our Board of Directors";
    const result = verifyOutcomes({ ...base, activism: [{ evidence_quote: quote, page: 1, description: "Cooperation agreement adding four directors" }] }, [quote]);
    expect(outcomesFlags(result)[0]?.severity).toBe("medium");
  });
});