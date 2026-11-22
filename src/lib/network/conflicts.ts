import type { Network, Edge, Conflict } from "./types";
export const isBoardSeat = (e: Edge) =>
  e.current &&
  (e.edge_type === "director_of" ||
    (e.edge_type === "affiliated_with" &&
      /\b(director|directors|board member|board chair|board of trustees|chairman|chairwoman)\b/i.test(
        e.label,
      )));
export function findConflicts(n: Network): Conflict[] {
  const edges = n.edges.filter((e) => e.verified && e.current);
  const names = new Map([...n.people, ...n.orgs].map((x) => [x.id, x.name]));
  const name = (id: string) => names.get(id) ?? "Disclosed entity";
  const flags = new Map<string, Conflict>();
  function add(
    rule: string,
    severity: Conflict["severity"],
    explanation: string,
    evidence: Edge[],
  ) {
    const edge_ids = [...new Set(evidence.map((e) => e.id))].sort();
    const id = rule + ":" + explanation;
    const existing = flags.get(id);
    if (existing) {
      existing.edge_ids = [...new Set([...existing.edge_ids, ...edge_ids])];
      existing.node_ids = [
        ...new Set([...existing.node_ids, ...evidence.flatMap((e) => [e.source_id, e.target_id])]),
      ];
      return;
    }
    flags.set(id, {
      id,
      rule,
      severity,
      explanation: explanation + " — potential conflict to review.",
      node_ids: [...new Set(evidence.flatMap((e) => [e.source_id, e.target_id]))],
      edge_ids,
    });
  }
  const boards = edges.filter(isBoardSeat);
  const analysed = new Set(n.orgs.filter((o) => o.ticker).map((o) => o.id));
  const insiders = edges.filter(
    (e) => e.edge_type === "director_of" || e.edge_type === "executive_of",
  );
  for (const person of n.people) {
    const seats = boards.filter((e) => e.source_id === person.id);
    const distinct = [...new Set(seats.map((e) => e.target_id))];
    const shared = seats.filter((e) => analysed.has(e.target_id));
    if (new Set(shared.map((e) => e.target_id)).size >= 2)
      add(
        "Shared directors",
        "low",
        `${person.name} has disclosed current board roles at ${[...new Set(shared.map((e) => name(e.target_id)))].join(" and ")}; matched by name`,
        shared,
      );
    if (distinct.length >= 5)
      add(
        "Overboarding",
        "medium",
        `${person.name} has ${distinct.length} disclosed current board seats`,
        seats,
      );
  }
  const seenInterlocks = new Set<string>();
  for (const a of insiders)
    for (const b of insiders) {
      if (a.target_id === b.target_id || a.source_id === b.source_id) continue;
      const ab = boards.find((e) => e.source_id === a.source_id && e.target_id === b.target_id);
      const ba = boards.find((e) => e.source_id === b.source_id && e.target_id === a.target_id);
      const key = [a.target_id, b.target_id].sort().join(":");
      if (ab && ba && !seenInterlocks.has(key)) {
        seenInterlocks.add(key);
        add(
          "Board interlock",
          "medium",
          `${name(a.source_id)} sits on ${name(b.target_id)}’s board and ${name(b.source_id)} sits on ${name(a.target_id)}’s board`,
          [a, b, ab, ba],
        );
      }
    }
  const committees = edges.filter(
    (e) => e.edge_type === "committee_member_of" && /compensation|remuneration/i.test(e.label),
  );
  for (const committee of committees) {
    const ceos = edges.filter(
      (e) =>
        e.edge_type === "executive_of" &&
        e.target_id === committee.target_id &&
        /\bCEO\b|chief executive/i.test(e.label),
    );
    for (const ceo of ceos) {
      if (ceo.source_id === committee.source_id) continue;
      const affiliations = edges.filter(
        (e) => e.source_id === committee.source_id && e.edge_type === "affiliated_with",
      );
      for (const affiliation of affiliations) {
        if (affiliation.target_id === committee.target_id) continue;
        const ceoRole = edges.find(
          (e) =>
            e.source_id === ceo.source_id &&
            e.target_id === affiliation.target_id &&
            (isBoardSeat(e) ||
              e.edge_type === "executive_of" ||
              e.edge_type === "major_holder_of" ||
              (e.edge_type === "affiliated_with" &&
                /\b(CEO|chief|president|executive|partner)\b/i.test(e.label))),
        );
        if (ceoRole)
          add(
            "Pay-setting conflict",
            "high",
            `${name(committee.source_id)} serves on ${name(committee.target_id)}’s compensation committee and is affiliated with ${name(affiliation.target_id)}, where CEO ${name(ceo.source_id)} also has a disclosed role`,
            [committee, ceo, affiliation, ceoRole],
          );
      }
    }
  }
  for (const transaction of edges.filter((e) => e.edge_type === "related_party_with")) {
    const company = n.orgs.find((o) => o.ticker === transaction.company_ticker);
    // Employee compensation disclosed by the issuer is not an outside-counterparty affiliation.
    if (!company || transaction.target_id === company.id) continue;
    const peers = insiders.filter((e) => e.target_id === company.id);
    for (const peer of peers) {
      const affiliation = edges.find(
        (e) =>
          e.source_id === peer.source_id &&
          e.target_id === transaction.target_id &&
          (e.edge_type === "affiliated_with" ||
            isBoardSeat(e) ||
            e.edge_type === "executive_of" ||
            e.edge_type === "major_holder_of"),
      );
      if (affiliation)
        add(
          "Related-party link",
          "medium",
          `${name(peer.source_id)} has a disclosed affiliation with transaction counterparty ${name(transaction.target_id)}`,
          [transaction, peer, affiliation],
        );
    }
  }
  for (const family of edges.filter((e) => e.edge_type === "family_of")) {
    const roles = insiders.filter(
      (e) => e.source_id === family.source_id || e.source_id === family.target_id,
    );
    if (roles.length)
      add(
        "Family ties",
        "medium",
        `${name(family.source_id)} and ${name(family.target_id)} have a disclosed ${family.label} relationship`,
        [family, ...roles],
      );
  }
  for (const controller of edges.filter(
    (e) =>
      e.source_type === "person" &&
      ((e.edge_type === "executive_of" && /\bCEO\b|chief executive/i.test(e.label)) ||
        (e.edge_type === "director_of" && /\bchair/i.test(e.label)) ||
        (e.edge_type === "major_holder_of" && Number(e.label.match(/([\d.]+)%/)?.[1]) >= 10)),
  )) {
    const controlled = edges.filter(
      (e) =>
        e.source_id === controller.source_id &&
        e.target_id !== controller.target_id &&
        ((e.edge_type === "affiliated_with" &&
          /\b(controlling (shareholder|owner)|majority (owner|shareholder)|controls)\b/i.test(
            e.label,
          )) ||
          (e.edge_type === "major_holder_of" && Number(e.label.match(/([\d.]+)%/)?.[1]) > 50)),
    );
    for (const control of controlled) {
      const transaction = edges.find(
        (e) =>
          e.edge_type === "related_party_with" &&
          e.target_id === control.target_id &&
          e.company_ticker === controller.company_ticker,
      );
      if (transaction)
        add(
          "Concentration",
          "high",
          `${name(controller.source_id)} has a senior or 10%+ ownership role at ${name(controller.target_id)} and disclosed control of counterparty ${name(control.target_id)}`,
          [controller, control, transaction],
        );
    }
  }
  return [...flags.values()];
}
