/** Pure helpers for scripts/backtest-governance.ts: which filings to score, and how the company name is hidden. */
import { seededShuffle, type SampleRow } from "./accounting/backtest";

export type Pick = SampleRow & { failed: boolean };
/** Every company that later failed, each with random companies from the same filing year that did not. */
export function pickCases(sample: SampleRow[], controlsPerFailure: number, seed: number): Pick[] {
  const failed = (r: SampleRow) => r.withdrawn !== null || r.bankrupt !== null;
  const year = (r: SampleRow) => r.asOf.slice(0, 4);
  const controls = seededShuffle(
    sample.filter((r) => !failed(r)),
    seed,
  );
  const used = new Set<string>();
  // Groups stay together, so stopping early still leaves complete comparisons.
  return seededShuffle(sample.filter(failed), seed).flatMap((f) => {
    const group = controls
      .filter((c) => year(c) === year(f) && !used.has(c.cik))
      .slice(0, controlsPerFailure);
    group.forEach((c) => used.add(c.cik));
    return [{ ...f, failed: true }, ...group.map((c) => ({ ...c, failed: false }))];
  });
}

/** The proxy document inside EDGAR's full submission text, without exhibits, images or headers. */
export function proxyDocument(submission: string): string | null {
  const block = /<DOCUMENT>\s*<TYPE>DEF 14A\b[\s\S]*?<TEXT>([\s\S]*?)<\/TEXT>/i.exec(submission);
  return block?.[1] ?? null;
}

const SUFFIX =
  /[\s,]+(?:incorporated|inc|corporation|corp|company|co|limited|ltd|llc|lp|l\.p|plc|holdings?|group|trust|n\.v|s\.a|\/[a-z]{2,3}\/?)\.?$/i;
/** Replaces the registered name and its short form. People are not hidden, which the output records. */
export function hideCompany(pages: string[], company: string): string[] {
  const names = [company.trim()];
  for (let name = company.trim(); SUFFIX.test(name);) {
    name = name.replace(SUFFIX, "").trim();
    names.push(name);
  }
  const patterns = names
    .filter((n) => n.length >= 4)
    .map((n) => {
      const words = n.split(/[\s,]+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      return new RegExp(`(?<![\\w])${words.join("[\\s,]+")}(?![\\w])`, "gi");
    });
  return pages.map((page) => patterns.reduce((text, p) => text.replace(p, "the Company"), page));
}
