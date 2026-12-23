import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import mnso from "./fixtures/mnso-submissions.json";
import { isThinDocument, limitedReportPlan, parseOwnership, sourceLabel as label2, governanceCandidates as gc2, incorporation as inc2, type Submissions as Subs2 } from "./sources";
import { describe, it, expect } from "vitest";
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
  it("derives upload IDs within the ticker and database policy format", async () => {
    for (let i = 0; i < 50; i++) expect(await uploadId("Pershing Square Holdings Ltd", [`page ${i}`])).toMatch(/^X-[A-Z0-9]{8}$/);
  });
  it("gives companies with the same first eight letters different upload IDs", async () => {
    const pages = ["Annual report"];
    expect(await uploadId("Standard Chartered", pages)).not.toBe(await uploadId("Standard Life", pages));
  });
  it("gives each document its own ID but recognises a repeat upload", async () => {
    const first = await uploadId("Kweichow Moutai", ["2024 annual report", "Board"]);
    expect(await uploadId("Kweichow Moutai", ["2025 annual report", "Board"])).not.toBe(first);
    expect(await uploadId("  kweichow   moutai ", ["2024 annual report", "Board"])).toBe(first);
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


describe("no dead ends", () => {
  it("MNSO (Cayman 20-F filer with many 6-Ks) uses its latest 20-F", () => {
    const c = gc2(mnso as Subs2, new Date("2026-11-22"));
    expect(c[0]?.form).toBe("20-F");
    expect(c[0]?.source_type).toBe("foreign-20f");
    expect(c[0]?.filing_date).toBe("2026-04-24");
    expect(inc2(mnso as Subs2)).toBe("Cayman Islands");
  });
  const mk = (forms: string[]): Subs2 => ({ filings: { recent: { form: forms, accessionNumber: forms.map((_, i) => `0000-${i}`), primaryDocument: forms.map((_, i) => `d${i}.htm`), filingDate: forms.map(() => "2026-06-01") } } });
  it("skips exhibit-only amendments when the full report exists", () => {
    expect(gc2(mk(["20-F/A", "20-F"]), new Date("2026-11-22")).map((c) => c.form)).toEqual(["20-F", "20-F/A"]);
    expect(isThinDocument(["Exhibit 99.1 consent of auditor"])).toBe(true);
  });
  it("tries 40-F for Canadian issuers after 20-F and before prospectuses", () => {
    expect(gc2(mk(["424B4", "40-F", "6-K"]), new Date("2026-11-22")).map((c) => c.form)).toEqual(["40-F", "424B4"]);
    expect(label2("foreign-40f", "40-F", "2026-03-01")).toContain("Canadian issuer");
  });
  it("plans a limited report when no governance filing exists", () => {
    const s = mk(["8-K", "4", "SC 13G", "10-Q", "3"]);
    expect(gc2(s)).toEqual([]);
    const plan = limitedReportPlan(s);
    expect(plan.insiders.map((x) => x.form)).toEqual(["4", "3"]);
    expect(plan.holders.map((x) => x.form)).toEqual(["SC 13G"]);
    expect(plan.risk?.form).toBe("10-Q");
    expect(label2("limited", "SEC company profile, Forms 3/4", "2026-11-22")).toBe("Limited report: no governance filing found; based on SEC company profile, Forms 3/4");
  });
  it("reads insider name and title from Form 4 XML", () => {
    expect(parseOwnership("<reportingOwner><rptOwnerName>Doe Jane</rptOwnerName><isDirector>1</isDirector><officerTitle>Chief Financial Officer</officerTitle></reportingOwner>")).toEqual({ name: "Doe Jane", title: "Director, Chief Financial Officer" });
  });
  it("the old 'No DEF 14A proxy statement found' error exists nowhere in the app", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && !p.endsWith("sources.test.ts") ? [p] : []; });
    for (const f of walk("src")) expect(readFileSync(f, "utf8")).not.toContain("No DEF 14A proxy statement found");
  });
});
