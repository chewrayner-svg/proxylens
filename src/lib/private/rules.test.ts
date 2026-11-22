import { describe, it, expect } from "vitest";
import { companyChecks } from "./companies-house";
import { privateScore, isFresh } from "./scoring";
import { UK_WEIGHTS, DOC_WEIGHTS, MAX_UPLOAD_BYTES, MAX_DIRECTORS } from "./types";
import type { CHData } from "./companies-house.server";
import type { PrivateFlag } from "./types";
const now = Date.parse("2026-11-22T00:00:00Z");
function data(): CHData {
  return {
    profile: {
      company_name: "Test",
      company_number: "12345678",
      company_status: "active",
      date_of_creation: "2000-01-01",
      accounts: { next_accounts: { overdue: false } },
      confirmation_statement: { overdue: false },
    },
    officers: [],
    pscs: [],
    filings: [],
    charges: [],
    appointments: [],
    limitations: [],
  };
}
const flags = (d: CHData) => companyChecks(d, now).flags;
function has(d: CHData, title: string) {
  return flags(d).find((f) => f.title === title);
}
describe("private company rules", () => {
  it("uses 20/20/20/15/15/10 register weights", () =>
    expect(UK_WEIGHTS).toEqual({
      "Filing discipline": 20,
      "Key person": 20,
      Control: 20,
      Board: 15,
      Financial: 15,
      "Track record": 10,
    }));
  it("uses 20/20/20/20/10/10 document weights", () =>
    expect(DOC_WEIGHTS).toEqual({
      Control: 20,
      "Key person": 20,
      Board: 20,
      "Investor protections": 20,
      Conflicts: 10,
      Process: 10,
    }));
  it("subtracts high24 medium12 low4 and adds positive6", () => {
    const make = (severity: PrivateFlag["severity"]): PrivateFlag => ({
      category: "Control",
      severity,
      title: "",
      explanation: "",
      policy_rule: "",
      evidence_quote: "",
      page: 1,
      verified: true,
    });
    expect(
      privateScore([make("high"), make("medium"), make("low"), make("positive")], { Control: 100 })
        .overall,
    ).toBe(66);
  });
  it("halves unverified penalties", () =>
    expect(
      privateScore(
        [
          {
            category: "Control",
            severity: "high",
            title: "",
            explanation: "",
            policy_rule: "",
            evidence_quote: "",
            page: 1,
            verified: false,
          },
        ],
        { Control: 100 },
      ).overall,
    ).toBe(88));
  it("expires after seven days", () => {
    expect(isFresh(new Date(now - 7 * 86400000 + 1).toISOString(), now)).toBe(true);
    expect(isFresh(new Date(now - 7 * 86400000).toISOString(), now)).toBe(false);
  });
  it("limits files to 20MB", () => expect(MAX_UPLOAD_BYTES).toBe(20971520));
  it("caps director lookups at 10", () => expect(MAX_DIRECTORS).toBe(10));
  it("flags overdue accounts high", () => {
    const d = data();
    d.profile.accounts = { next_accounts: { overdue: true } };
    expect(has(d, "Accounts overdue")?.severity).toBe("high");
  });
  it("flags overdue confirmation statements", () => {
    const d = data();
    d.profile.confirmation_statement = { overdue: true };
    expect(has(d, "Confirmation statement overdue")?.severity).toBe("medium");
  });
  it("includes clean filings as a strength", () =>
    expect(has(data(), "Filings up to date")?.severity).toBe("positive"));
  it("flags late filing descriptions", () => {
    const d = data();
    d.filings = [{ description: "late-accounts" }];
    expect(has(d, "Late-filing references")?.severity).toBe("low");
  });
  it("flags a sole director", () => {
    const d = data();
    d.officers = [{ name: "Rowan, Alex", officer_role: "director" }];
    expect(has(d, "One active director")?.severity).toBe("high");
  });
  it("flags sole director majority control by normalized name", () => {
    const d = data();
    d.officers = [{ name: "Rowan, Alex", officer_role: "director" }];
    d.pscs = [
      { name: "Mr Alex Rowan", kind: "individual-person-with-significant-control", natures_of_control: ["ownership-of-shares-50-to-75-percent"] },
    ];
    expect(has(d, "Sole director is majority controller")?.severity).toBe("high");
  });
  it("counts a dissolved company once across multiple appointments", () => {
    const d = data();
    d.officers = [{ name: "Alex", officer_role: "director" }];
    d.appointments = [
      {
        name: "Alex",
        items: [
          { appointed_to: { company_number: "87654321", company_status: "dissolved" } },
          { appointed_to: { company_number: "87654321", company_status: "dissolved" } },
        ],
      },
    ];
    expect(has(d, "Alex: company links")?.explanation).toContain(
      "1 companies that were later dissolved",
    );
  });
  it("flags 75–100 percent voting control", () => {
    const d = data();
    d.pscs = [{ name: "Alex", kind: "individual-person-with-significant-control", natures_of_control: ["voting-rights-75-to-100-percent"] }];
    expect(has(d, "Concentrated control")?.severity).toBe("high");
  });
  it("flags control filings in the last three years only", () => {
    const d = data();
    d.filings = [
      { type: "PSC01", date: "2024-01-01" },
      { type: "PSC01", date: "2020-01-01" },
    ];
    expect(has(d, "Recent control changes")?.explanation).toContain("1 new-PSC notifications");
  });
  it("counts appointments and resignations relative to board size", () => {
    const d = data();
    d.officers = [
      { officer_role: "director", appointed_on: "2025-01-01" },
      { officer_role: "director", appointed_on: "2020-01-01", resigned_on: "2026-01-01" },
    ];
    expect(has(d, "Director turnover")?.explanation).toContain("2.00 events");
  });
  it("flags no director appointed in five years", () => {
    const d = data();
    d.officers = [{ officer_role: "director", appointed_on: "2020-01-01" }];
    expect(has(d, "No new active directors in five years")?.severity).toBe("low");
  });
  it("counts outstanding charges and names lenders", () => {
    const d = data();
    d.charges = [
      { status: "outstanding", persons_entitled: [{ name: "Bank" }] },
      { status: "satisfied" },
    ];
    expect(has(d, "Outstanding secured charges")?.explanation).toContain(
      "1 outstanding charges. Lenders: Bank",
    );
  });
  it("includes no outstanding charges as a strength", () =>
    expect(has(data(), "No outstanding charges")?.severity).toBe("positive"));
  it("flags non-active company status high", () => {
    const d = data();
    d.profile.company_status = "liquidation";
    expect(has(d, "Company is not active")?.severity).toBe("high");
  });
  it("counts dissolved links without implying misconduct", () => {
    const d = data();
    d.officers = [{ name: "Alex", officer_role: "director" }];
    d.appointments = [{ name: "Alex", items: [{ appointed_to: { company_status: "dissolved" } }] }];
    expect(has(d, "Alex: company links")?.explanation).toContain(
      "1 companies that were later dissolved",
    );
  });
  it("flags five or more active appointments", () => {
    const d = data();
    d.officers = [{ name: "Alex", officer_role: "director" }];
    d.appointments = [
      {
        name: "Alex",
        items: Array.from({ length: 5 }, () => ({ appointed_to: { company_status: "active" } })),
      },
    ];
    expect(has(d, "Alex: multiple appointments")?.severity).toBe("medium");
  });
  it("does not flag corporate parent ownership as high concentration", () => {
    const d = data();
    d.pscs = [{ name: "Parent Ltd", kind: "corporate-entity-person-with-significant-control",
      identification: { registration_number: "12711328", country_registered: "England" },
      natures_of_control: ["ownership-of-shares-75-to-100-percent"] }];
    expect(has(d, "Concentrated control")).toBeUndefined();
    expect(has(d, "Part of a group")?.severity).toBe("low");
    expect(has(d, "Part of a group")?.parent_company_number).toBe("12711328");
  });
  it("resolves two parent levels to the individual controlling the top company", () => {
    const d = data();
    const corporate = (name: string, number: string) => ({ name,
      kind: "corporate-entity-person-with-significant-control",
      identification: { registration_number: number, country_registered: "United Kingdom" },
      natures_of_control: ["ownership-of-shares-75-to-100-percent"] });
    d.pscs = [corporate("Parent", "12711328")];
    d.ownership = [
      { profile: d.profile, pscs: d.pscs },
      { profile: { ...d.profile, company_name: "Parent", company_number: "12711328" }, pscs: [corporate("Top", "87654321")] },
      { profile: { ...d.profile, company_name: "Top", company_number: "87654321" }, pscs: [{ name: "Alex", kind: "individual-person-with-significant-control", natures_of_control: ["voting-rights-75-to-100-percent"] }] },
    ];
    expect(has(d, "Concentrated control")?.severity).toBe("high");
    expect(has(d, "Concentrated control")?.evidence_url).toBe("https://find-and-update.company-information.service.gov.uk/company/87654321/persons-with-significant-control");
    expect(companyChecks(d, now).ownership_chain.map(n => n.name)).toEqual(["Test", "Parent", "Top", "Alex"]);
  });
  it("flags a single individual in the 50–75% band medium", () => {
    const d = data();
    d.pscs = [{ name: "Alex", kind: "individual-person-with-significant-control", natures_of_control: ["ownership-of-shares-50-to-75-percent"] }];
    expect(has(d, "Concentrated control")?.severity).toBe("medium");
  });
  it("flags protected super-secure ownership medium without inferring control", () => {
    const d = data();
    d.pscs = [{ kind: "super-secure-person-with-significant-control" }];
    expect(has(d, "Ownership not fully disclosed")?.severity).toBe("medium");
    expect(has(d, "Concentrated control")).toBeUndefined();
  });
  it("flags exempt ownership medium", () => {
    const d = data();
    d.pscs = [{ statement: "psc-exempt-as-trading-on-regulated-market" }];
    expect(has(d, "Ownership not fully disclosed")?.severity).toBe("medium");
  });
  it("excludes routine PSC detail changes and counts corporate notifications and cessations", () => {
    const d = data();
    d.filings = ["PSC02", "PSC08", "PSC04", "PSC05", "PSC06"].map(type => ({ type, date: "2025-01-01" }));
    const flag = has(d, "Recent control changes");
    expect(flag?.explanation).toContain("1 new-PSC notifications (PSC01–PSC03) and 1 PSC cessations");
    d.filings = [{ type: "PSC05", date: "2025-01-01" }];
    expect(has(d, "Recent control changes")).toBeUndefined();
  });
});
