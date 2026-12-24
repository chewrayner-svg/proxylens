// Turns one company's relationship records into the ownership map shown on its report.
import type { Edge, Network } from "./types";

/** "role" is a job or shareholding, "money" a disclosed dealing, "family" a family tie. */
export type TieKind = "role" | "money" | "family";
export type Holder = { id: string; name: string; pct: number; fact: Edge };
export type Tie = { id: string; name: string; kind: TieKind; facts: Edge[] };
export type Member = {
  id: string;
  name: string;
  title: string;
  roles: Edge[];
  committees: Edge[];
  ties: Tie[];
  vote: { year: number; support: number } | null;
};
export type OutsideParty = { id: string; name: string; kind: TieKind; members: string[] };
export type OwnershipMap = { holders: Holder[]; members: Member[]; outside: OutsideParty[] };

const kindOf = (facts: Edge[]): TieKind =>
  facts.some((f) => f.edge_type === "family_of") ? "family"
    : facts.some((f) => f.edge_type === "related_party_with") ? "money" : "role";

function titleOf(roles: Edge[]) {
  const labels = roles.map((r) => r.label);
  const director = roles.some((r) => r.edge_type === "director_of");
  if (roles.some((r) => r.edge_type === "executive_of" && /\bCEO\b|chief executive/i.test(r.label)))
    return director ? "CEO and director" : "CEO";
  return labels.find((l) => /chair/i.test(l)) ?? (director ? "Director" : (labels[0] ?? ""));
}

export function ownershipMap(network: Network, ticker: string): OwnershipMap | null {
  // Every company role points at the company itself, whatever name or ticker its record carries.
  const seat = network.edges.find((e) => e.company_ticker === ticker && (e.edge_type === "director_of" || e.edge_type === "executive_of"));
  const company = network.orgs.find((o) => o.id === seat?.target_id);
  if (!company) return null;
  const names = new Map([...network.people, ...network.orgs].map((x) => [x.id, x.name]));
  const edges = network.edges.filter((e) => e.company_ticker === ticker && e.current && names.has(e.source_id) && names.has(e.target_id));

  const holders = new Map<string, Holder>();
  for (const e of edges) {
    if (e.edge_type !== "major_holder_of" || e.target_id !== company.id) continue;
    const pct = Number(/([\d.]+)%/.exec(e.label)?.[1]);
    if (pct > 0 && pct <= 100 && pct > (holders.get(e.source_id)?.pct ?? 0))
      holders.set(e.source_id, { id: e.source_id, name: names.get(e.source_id)!, pct, fact: e });
  }

  const tiesOf = (id: string): Tie[] => {
    const facts = new Map<string, Edge[]>();
    for (const e of edges) {
      const other =
        e.edge_type === "family_of" && e.target_id === id ? e.source_id
          : e.source_id === id && ["affiliated_with", "related_party_with", "family_of"].includes(e.edge_type) ? e.target_id : null;
      if (other && other !== company.id && other !== id) facts.set(other, [...(facts.get(other) ?? []), e]);
    }
    return [...facts]
      .map(([tie, f]) => ({ id: tie, name: names.get(tie)!, kind: kindOf(f), facts: f }))
      .sort((a, b) => Number(a.kind === "role") - Number(b.kind === "role"));
  };

  const members = network.people.flatMap((p): Member[] => {
    const held = edges.filter((e) => e.source_id === p.id && e.target_id === company.id);
    const roles = held.filter((e) => e.edge_type === "director_of" || e.edge_type === "executive_of");
    const ties = tiesOf(p.id);
    // Executives who are not directors appear only when the filing discloses something to review.
    if (!roles.some((e) => e.edge_type === "director_of") && !(roles.length && ties.some((t) => t.kind !== "role"))) return [];
    const vote = network.votes
      .filter((v) => v.ticker === ticker && v.person_id === p.id && v.verified && v.support_pct !== null)
      .sort((a, b) => b.year - a.year)[0];
    return [{
      id: p.id, name: p.name, title: titleOf(roles), roles,
      committees: held.filter((e) => e.edge_type === "committee_member_of"),
      ties, vote: vote ? { year: vote.year, support: vote.support_pct! } : null,
    }];
  });
  if (!members.length) return null;
  const rank = (m: Member) => (m.title.startsWith("CEO") ? 0 : /chair/i.test(m.title) ? 1 : 2);
  members.sort((a, b) => rank(a) - rank(b) || b.ties.length - a.ties.length || a.name.localeCompare(b.name));

  const inside = new Set(members.map((m) => m.id));
  const outside = new Map<string, OutsideParty>();
  for (const m of members)
    for (const t of m.ties) {
      if (inside.has(t.id)) continue;
      const party = outside.get(t.id) ?? { id: t.id, name: t.name, kind: "role" as TieKind, members: [] };
      party.members.push(m.id);
      if (t.kind !== "role") party.kind = t.kind;
      outside.set(t.id, party);
    }
  return { holders: [...holders.values()].sort((a, b) => b.pct - a.pct), members, outside: [...outside.values()] };
}

/** With nobody selected, the map shows only the outside ties worth a closer look. */
export const tiesToReview = (map: OwnershipMap) =>
  map.outside.filter((o) => o.kind !== "role" || o.members.length > 1);
