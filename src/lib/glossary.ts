export const GLOSSARY = [
  ['TSR', 'Total shareholder return measures the change in share value plus dividends over a period.'],
  ['say-on-pay', 'A shareholder vote on executive pay, usually advisory rather than binding.'],
  ['PSC', 'A person with significant control owns or controls a substantial part of a UK company.'],
  ['DEF 14A', 'The final US proxy statement explains matters shareholders are asked to vote on.'],
  ['20-F', 'An annual report filed with the SEC by many companies based outside the US.'],
  ['10-K', 'A US public company’s annual SEC report covering its business, finances and risks.'],
  ['prospectus', 'A document explaining an investment offering, its terms and its risks.'],
  ['staggered board', 'A board whose directors are elected in separate groups across different years.'],
  ['poison pill', 'A defence that makes an unwanted takeover harder by diluting a buyer’s ownership.'],
  ['dual-class shares', 'Different share classes give some shareholders more votes per share than others.'],
  ['supermajority', 'A voting requirement higher than a simple majority, often two-thirds or more.'],
  ['independent director', 'A director without relationships that would materially compromise judgement about the company.'],
  ['lead independent director', 'An independent director who coordinates other independent directors, often when the CEO also chairs the board.'],
  ['overboarding', 'Serving on so many boards that a director may not have enough time for each role.'],
  ['related-party transaction', 'A deal involving the company and someone connected to its management, directors or owners.'],
  ['broker non-votes', 'Shares a broker cannot vote on a matter because the owner has not provided instructions.'],
  ['controlled company', 'A company where one person or group holds a majority of voting power.'],
] as const;
const aliases: Record<string, string> = { 'dual-class': 'dual-class shares', 'dual class': 'dual-class shares', 'related party transaction': 'related-party transaction' };
export function glossaryParts(text: string, seen = new Set<string>()) {
  const terms = [...GLOSSARY.map(([term]) => term), ...Object.keys(aliases)].sort((a,b) => b.length-a.length);
  const pattern = new RegExp(`\\b(${terms.join('|')})(s)?\\b`, 'gi');
  const parts: { text: string; definition?: string }[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const token = match[1]; if (!token || match.index === undefined) continue;
    const canonical = aliases[token.toLowerCase()] ?? token;
    const entry = GLOSSARY.find(([term]) => term.toLowerCase() === canonical.toLowerCase());
    if (!entry || seen.has(entry[0])) continue;
    parts.push({ text: text.slice(cursor, match.index) });
    parts.push({ text: match[0], definition: entry[1] });
    seen.add(entry[0]); cursor = match.index + match[0].length;
  }
  parts.push({ text: text.slice(cursor) });
  return parts;
}
/** Stable per-text snapshots avoid mutating shared state during React render/hydration. */
export function glossaryScopes(texts: string[]) {
  const seen = new Set<string>();
  return texts.map(text => { const scope = new Set(seen); glossaryParts(text, seen); return scope; });
}