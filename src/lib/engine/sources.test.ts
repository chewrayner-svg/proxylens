import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { incorporation, governanceCandidates, partIIIHasGovernance, selectGovernancePages, uploadId, type Submissions } from "./sources";

const subs = (rows: [string, string][], extra: Partial<Submissions> = {}): Submissions => ({
  ...extra,
  filings: { recent: { form: rows.map((r) => r[0]), filingDate: rows.map((r) => r[1]), accessionNumber: rows.map((_, i) => `0000-${i}`), primaryDocument: rows.map((_, i) => `d${i}.htm`) } },
});
const today = new Date("2026-11-22");

describe("governance source finder", () => {
  it("prefers a DEF 14A filed within 15 months", () => {
    expect(governanceCandidates(subs([["10-K", "2026-02-01"], ["DEF 14A", "2026-03-01"]]), today)[0]?.form).toBe("DEF 14A");
  });
  it("skips a DEF 14A older than 15 months in favour of the 10-K", () => {
    const c = governanceCandidates(subs([["10-K", "2026-02-01"], ["DEF 14A", "2025-03-01"]]), today);
    expect(c[0]).toMatchObject({ form: "10-K", needsPartIII: true });
  });
  it("uses the 20-F for foreign private issuers", () => {
    expect(governanceCandidates(subs([["6-K", "2026-11-13"], ["20-F", "2026-04-16"]]), today)[0]?.source_type).toBe("foreign-20f");
  });
  it("uses the IPO prospectus for newly listed companies", () => {
    expect(governanceCandidates(subs([["10-Q", "2026-11-06"], ["424B4", "2026-04-30"], ["S-1", "2026-03-10"]]), today)[0]).toMatchObject({ form: "424B4", source_type: "prospectus" });
  });
  it("uses the fund path for registered funds", () => {
    const c = governanceCandidates(subs([["NPORT-P", "2026-11-20"], ["N-CSRS", "2026-08-21"], ["424B4", "2026-04-30"]]), today);
    expect(c.map((x) => x.form)).toEqual(["424B4", "N-CSRS"]);
    expect(c[0]?.source_type).toBe("fund");
  });
  it("rejects a 10-K Part III that only refers to the proxy", () => {
    expect(partIIIHasGovernance("Item 10. Incorporated by reference to our proxy statement.")).toBe(false);
    expect(partIIIHasGovernance("Item 10 Directors ... Summary Compensation Table ... Certain Relationships")).toBe(true);
  });
  it("keeps page numbering when trimming long documents", () => {
    const pages = Array.from({ length: 200 }, (_, i) => (i === 150 ? "Executive Compensation\nSalary" : "Risk factors ".repeat(400)));
    const out = selectGovernancePages(pages, "prospectus", 50_000);
    expect(out).toHaveLength(200);
    expect(out[150]).toContain("Executive Compensation");
    expect(out[10]).toBe("");
  });
  it("names the state of incorporation", () => {
    expect(incorporation(subs([], { stateOfIncorporation: "NV", stateOfIncorporationDescription: "NV" }))).toBe("Nevada");
  });
  it("derives upload IDs within the ticker format", () => {
    expect(uploadId("Pershing Square Holdings Ltd")).toBe("X-PERSHING");
  });
});

describe("Anthropic key usage", () => {
  it("no code path reads the exhausted original key", () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(p) && !p.endsWith("sources.test.ts")) files.push(p); });
    walk("src");
    const offenders = files.filter((f) => /\b(anthropic_api_key|ANTHROPIC_API_KEY)\b/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
