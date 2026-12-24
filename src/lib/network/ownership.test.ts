import { describe, expect, it } from "vitest";
import { ownershipMap, tiesToReview } from "./ownership";
import type { Edge, EdgeType, Network } from "./types";

const entity = (id: string) => ({ id, name: id, normalised_name: id });
const edge = (source_id: string, edge_type: EdgeType, target_id: string, label: string, more: Partial<Edge> = {}): Edge => ({
  id: [source_id, edge_type, target_id, label].join(), source_type: "person", source_id, target_type: "org", target_id, edge_type, label,
  current: true, evidence_quote: "", page: 1, filing_url: "", verified: true, company_ticker: "ACME", ...more,
});
const network: Network = {
  people: ["Ann", "Bob", "Cy", "Dee", "Eve"].map(entity),
  orgs: ["Acme", "Fund", "Club", "Shop"].map((id) => ({ ...entity(id), ticker: null })),
  edges: [
    edge("Bob", "director_of", "Acme", "Director"),
    edge("Ann", "director_of", "Acme", "Director"),
    edge("Ann", "executive_of", "Acme", "Chief Executive Officer"),
    edge("Cy", "executive_of", "Acme", "Treasurer"),
    edge("Dee", "executive_of", "Acme", "Counsel"),
    edge("Fund", "major_holder_of", "Acme", "7.5% beneficial ownership", { source_type: "org" }),
    edge("Ann", "major_holder_of", "Acme", "20% beneficial ownership"),
    edge("Ann", "affiliated_with", "Club", "Member"),
    edge("Bob", "affiliated_with", "Club", "Member"),
    edge("Bob", "affiliated_with", "Shop", "Owner", { current: false }),
    edge("Dee", "related_party_with", "Shop", "Rent"),
    edge("Ann", "family_of", "Bob", "Siblings", { target_type: "person" }),
    edge("Eve", "director_of", "Acme", "Director", { company_ticker: "OTHER" }),
  ],
  votes: [2024, 2025].map((year) => ({ ticker: "ACME", person_id: "Bob", year, for: 1, against: 1, abstain: 0, broker_non_votes: 0, support_pct: year - 1950, filing_url: "", verified: true, evidence_quote: "", page: 1 })),
  builds: [],
};

describe("ownership map", () => {
  const map = ownershipMap(network, "ACME")!;
  it("lists holders by size and the board with the chief executive first", () => {
    expect(map.holders.map((h) => [h.name, h.pct])).toEqual([["Ann", 20], ["Fund", 7.5]]);
    expect(map.members.map((m) => [m.name, m.title])).toEqual([["Ann", "CEO and director"], ["Bob", "Director"], ["Dee", "Counsel"]]);
  });
  it("shows family ties from both sides and drops past roles", () => {
    expect(map.members[1]!.ties.map((t) => [t.name, t.kind])).toEqual([["Ann", "family"], ["Club", "role"]]);
    expect(map.members[1]!.vote).toEqual({ year: 2025, support: 75 });
  });
  it("puts forward disclosed dealings and shared links only", () =>
    expect(tiesToReview(map).map((o) => [o.name, o.kind, o.members])).toEqual([["Club", "role", ["Ann", "Bob"]], ["Shop", "money", ["Dee"]]]));
  it("is absent without records", () => expect(ownershipMap(network, "NONE")).toBeNull());
});
