import { norm, normalizeQuote, verifyQuote } from "../engine/scoring";
import type { Election } from "./types";
export function supportPercent(votesFor: number, votesAgainst: number): number | null {
  return votesFor + votesAgainst > 0 ? (100 * votesFor) / (votesFor + votesAgainst) : null;
}
export function verifyElection(e: Election, pages: string[]): [boolean, number] {
  const clean = pages.map((p) => p.replace(/(?<=\d)[,\u00a0](?=\d)/g, ""));
  // Verify the named row, not numbers independently found elsewhere in the filing.
  const fullName = norm(e.director);
  if (fullName.length < 3) return [false, e.page];
  const values = [e.votes_for, e.votes_against, e.abstentions, e.broker_non_votes];
  for (let i = 0; i < clean.length; i++) {
    const p = clean[i];
    if (!p) continue;
    const text = norm(p);
    for (
      let at = text.indexOf(fullName);
      at >= 0;
      at = text.indexOf(fullName, at + fullName.length)
    ) {
      const row = text
        .slice(at + fullName.length, at + fullName.length + 600)
        .replace(/\bnumber of (?:shares|broker non votes)\b/g, " ")
        .replace(/\b(?:for|against|abstaining|abstentions|broker non votes)\b/g, " ")
        .replace(/\s+/g, " ");
      const counts = /^\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)(?=\s|$)/.exec(row);
      const ok =
        counts !== null && values.every((value, index) => Number(counts[index + 1]) === value);
      const [quoteOK] = verifyQuote(e.evidence_quote, e.page, pages.map(normalizeQuote));
      if (ok && quoteOK) return [true, i + 1];
    }
  }
  return [false, e.page];
}
