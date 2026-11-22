import { describe, it, expect, vi, afterEach } from "vitest";
import { normalisePerson, normaliseOrg } from "./resolution";
import { findConflicts } from "./conflicts";
import { verifyElection, supportPercent } from "./verification";
import { voteFilings } from "./extract.server";
import type { Network, Edge, Election } from "./types";
function fixture(): Network {
  return {
    people: ["alice", "bob", "carol"].map((id) => ({ id, name: id, normalised_name: id })),
    orgs: ["a", "b", "c", "d", "e", "f"].map((id) => ({
      id,
      name: id,
      normalised_name: id,
      ticker: id === "a" || id === "b" ? id.toUpperCase() : null,
    })),
    edges: [],
    votes: [],
    builds: [],
  };
}
function edge(
  n: Network,
  source: string,
  target: string,
  kind: Edge["edge_type"],
  label = "",
  verified = true,
  current = true,
) {
  const e: Edge = {
    id: String(n.edges.length),
    source_id: source,
    target_id: target,
    source_type: "person",
    target_type: kind === "family_of" ? "person" : "org",
    edge_type: kind,
    label,
    current,
    verified,
    evidence_quote: "A verified fixture quote with all required names and disclosed roles.",
    page: 1,
    filing_url: "https://www.sec.gov/Archives/edgar/data/1/report.htm",
    company_ticker: "A",
  };
  n.edges.push(e);
  return e;
}
describe("conservative entity resolution", () => {
  it("removes middle initials, titles and suffixes but matches no fuzzy names", () => {
    expect(normalisePerson("Dr. Alice M. Smith Jr.")).toBe("alice smith");
    expect(normalisePerson("Alice Smith")).toBe("alice smith");
    expect(normalisePerson("Alicia Smith")).not.toBe(normalisePerson("Alice Smith"));
    expect(normalisePerson("Alice Mary Smith")).not.toBe(normalisePerson("Alice Smith"));
  });
  it("normalises legal organisation suffixes", () => {
    expect(normaliseOrg("The NVIDIA Corp. LLC")).toBe("nvidia");
    expect(normaliseOrg("NVIDIA plc Ltd")).toBe("nvidia");
  });
});
describe("verified deterministic conflicts", () => {
  it("requires reciprocal board links for a board interlock", () => {
    const n = fixture();
    edge(n, "alice", "a", "executive_of", "CEO");
    edge(n, "bob", "b", "executive_of", "CEO");
    edge(n, "alice", "b", "affiliated_with", "Director");
    expect(findConflicts(n).some((f) => f.rule === "Board interlock")).toBe(false);
    edge(n, "bob", "a", "affiliated_with", "Director");
    expect(findConflicts(n).find((f) => f.rule === "Board interlock")?.severity).toBe("medium");
  });
  it("flags compensation member affiliation shared with CEO", () => {
    const n = fixture();
    edge(n, "alice", "a", "executive_of", "CEO");
    edge(n, "bob", "a", "committee_member_of", "Compensation committee member");
    edge(n, "bob", "b", "affiliated_with", "Partner");
    edge(n, "alice", "b", "affiliated_with", "Director");
    expect(findConflicts(n).find((f) => f.rule === "Pay-setting conflict")?.severity).toBe("high");
  });
  it("flags an insider affiliated with a transaction counterparty", () => {
    const n = fixture();
    edge(n, "alice", "a", "director_of", "Director");
    edge(n, "alice", "b", "affiliated_with", "Partner");
    edge(n, "bob", "b", "related_party_with", "Disclosed transaction");
    expect(findConflicts(n).find((f) => f.rule === "Related-party link")?.severity).toBe("medium");
  });
  it("does not treat issuer-paid employee compensation as an external affiliation", () => {
    const n = fixture();
    edge(n, "alice", "a", "director_of", "Director");
    edge(n, "bob", "a", "related_party_with", "Family member employed by issuer");
    expect(findConflicts(n).some((f) => f.rule === "Related-party link")).toBe(false);
  });
  it("combines duplicate roles into one related-party flag with all evidence", () => {
    const n = fixture();
    edge(n, "alice", "a", "director_of", "Director");
    edge(n, "alice", "a", "executive_of", "CEO");
    edge(n, "alice", "b", "affiliated_with", "Partner");
    edge(n, "alice", "b", "related_party_with", "Transaction");
    expect(findConflicts(n).filter((f) => f.rule === "Related-party link")).toHaveLength(1);
  });
  it("flags disclosed family ties involving insiders", () => {
    const n = fixture();
    edge(n, "alice", "a", "director_of", "Director");
    edge(n, "alice", "bob", "family_of", "siblings");
    expect(findConflicts(n).find((f) => f.rule === "Family ties")?.severity).toBe("medium");
  });
  it("requires at least two analysed board seats for shared directors", () => {
    const n = fixture();
    edge(n, "alice", "a", "director_of", "Director");
    edge(n, "alice", "c", "affiliated_with", "Director");
    expect(findConflicts(n).some((f) => f.rule === "Shared directors")).toBe(false);
    edge(n, "alice", "b", "director_of", "Director");
    expect(findConflicts(n).find((f) => f.rule === "Shared directors")?.explanation).toContain(
      "matched by name",
    );
  });
  it("flags overboarding at five current distinct board seats, not four", () => {
    const n = fixture();
    for (const org of ["a", "b", "c", "d"]) edge(n, "alice", org, "affiliated_with", "Director");
    expect(findConflicts(n).some((f) => f.rule === "Overboarding")).toBe(false);
    edge(n, "alice", "e", "affiliated_with", "Director");
    expect(findConflicts(n).find((f) => f.rule === "Overboarding")?.explanation).toContain(
      "5 disclosed current board seats",
    );
  });
  it("requires disclosed counterparty control plus CEO/chair/10% ownership", () => {
    const n = fixture();
    edge(n, "alice", "a", "major_holder_of", "9% beneficial ownership");
    edge(n, "alice", "b", "affiliated_with", "Controlling owner");
    edge(n, "alice", "b", "related_party_with", "Transaction");
    expect(findConflicts(n).some((f) => f.rule === "Concentration")).toBe(false);
    edge(n, "alice", "a", "major_holder_of", "10% beneficial ownership");
    expect(findConflicts(n).find((f) => f.rule === "Concentration")?.severity).toBe("high");
  });
  it("never flags unverified edges or former seats", () => {
    const n = fixture();
    for (const org of ["a", "b", "c", "d", "e"])
      edge(n, "alice", org, "affiliated_with", "Director", false);
    expect(findConflicts(n)).toEqual([]);
    for (const e of n.edges) {
      e.verified = true;
      e.current = false;
    }
    expect(findConflicts(n)).toEqual([]);
  });
});
const election: Election = {
  year: 2026,
  director: "Alice Smith",
  votes_for: 1000,
  votes_against: 100,
  abstentions: 10,
  broker_non_votes: 20,
  evidence_quote: "Alice Smith 1,000 100 10 20",
  page: 9,
};
describe("shareholder election evidence", () => {
  it("computes for divided by for plus against", () => {
    expect(supportPercent(900, 100)).toBe(90);
    expect(supportPercent(0, 0)).toBeNull();
  });
  it("verifies adjacent counts in the named row and corrects the page", () => {
    expect(verifyElection(election, ["Election results\nAlice Smith\n1,000\n100\n10\n20"])).toEqual(
      [true, 1],
    );
  });
  it("verifies counts separated by the SEC table's repeated field labels", () => {
    const text =
      "Alice Smith Number of shares For 1,000 Number of shares Against 100 Number of shares Abstaining 10 Number of Broker Non-Votes 20";
    expect(verifyElection({ ...election, evidence_quote: text }, [text])).toEqual([true, 1]);
  });
  it("checks later occurrences when a director is mentioned before the voting table", () => {
    expect(
      verifyElection(election, [
        "Alice Smith is a director. Election results: Alice Smith 1,000 100 10 20",
      ]),
    ).toEqual([true, 1]);
  });
  it("rejects a missing director name without matching another row", () => {
    expect(verifyElection({ ...election, director: "" }, ["Alice Smith 1,000 100 10 20"])).toEqual([
      false,
      9,
    ]);
  });
  it("rejects numbers from another person’s row", () => {
    expect(verifyElection(election, ["Alice Smith 900 1 1 2\nBob Jones 1,000 100 10 20"])).toEqual([
      false,
      9,
    ]);
  });
  it("rejects an invented quote even when numbers match", () => {
    expect(
      verifyElection(
        { ...election, evidence_quote: "This invented election evidence is not in the filing" },
        ["Alice Smith 1,000 100 10 20"],
      ),
    ).toEqual([false, 9]);
  });
});
afterEach(() => vi.unstubAllGlobals());
it("selects only Item 5.07 8-K filings within the last three years including historical indexes", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          filings: {
            recent: {
              form: ["8-K", "8-K", "10-K"],
              accessionNumber: ["1-1", "1-2", "1-3"],
              primaryDocument: ["a.htm", "b.htm", "c.htm"],
              filingDate: ["2026-06-01", "2026-06-02", "2026-06-03"],
              items: ["5.07", "2.02", "5.07"],
            },
            files: [{ name: "old.json", filingTo: "2024-01-01" }],
          },
        }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          form: ["8-K", "8-K"],
          accessionNumber: ["1-4", "1-5"],
          primaryDocument: ["d.htm", "e.htm"],
          filingDate: ["2024-06-01", "2023-11-21"],
          items: ["5.07", "5.07"],
        }),
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  const filings = await voteFilings(
    "0000000001",
    "ProxyLens test",
    new Date("2026-11-22T00:00:00Z"),
  );
  expect(filings.map((f) => f.year)).toEqual([2026, 2024]);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
