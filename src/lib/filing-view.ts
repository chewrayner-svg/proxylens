// Shared by the server (which builds readable filing pages) and the evidence panel (which finds quotes in them).
import type { Report } from "./report-types";

/** A paragraph, or the cells of one table row. */
export type Block = string | string[];
/** An empty page is one the analysis left out. */
export type FilingPage = Block[];
export type Mark = { page: number; block: number; cell: number; start: number; end: number };

const SEC_DOCUMENT = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d+\/[\w.-]+\.html?$/i;

/** Uploads, Companies House reports and limited reports do not map to one readable SEC document. */
export const hasFilingView = (meta: Pick<Report["meta"], "url" | "source_type">) =>
  SEC_DOCUMENT.test(meta.url) && meta.source_type !== "limited";

/** Letters and digits only, so spacing, punctuation and line breaks never hide a match. */
function letters(text: string) {
  let out = "";
  const at: number[] = [];
  let i = 0;
  for (const char of text) {
    for (const c of char.normalize("NFKC").toLowerCase())
      if (/[\p{L}\p{N}]/u.test(c)) {
        out += c;
        for (let k = 0; k < c.length; k++) at.push(i);
      }
    i += char.length;
  }
  return { out, at };
}

function find(pages: FilingPage[], numbers: number[], needle: string): Mark[] | null {
  let stream = "";
  const parts: { from: number; at: number[]; page: number; block: number; cell: number }[] = [];
  for (const page of numbers)
    pages[page - 1]?.forEach((b, block) =>
      (typeof b === "string" ? [b] : b).forEach((text, cell) => {
        const { out, at } = letters(text);
        if (out) parts.push({ from: stream.length, at, page, block, cell });
        stream += out;
      }),
    );
  const start = stream.indexOf(needle);
  if (start < 0) return null;
  const end = start + needle.length;
  return parts.flatMap(({ from, at, page, block, cell }) => {
    const a = Math.max(0, start - from), z = Math.min(at.length, end - from);
    return a < z ? [{ page, block, cell, start: at[a] ?? 0, end: (at[z - 1] ?? 0) + 1 }] : [];
  });
}

/** Find a quote on its cited page, then across a page turn, then anywhere else in the filing. */
export function locateQuote(pages: FilingPage[], quote: string, page: number): Mark[] {
  const needle = letters(quote).out;
  if (needle.length < 8) return [];
  const near = find(pages, [page], needle) ?? find(pages, [page, page + 1], needle) ?? find(pages, [page - 1, page], needle);
  if (near) return near;
  for (let i = 1; i <= pages.length; i++) {
    const found = find(pages, [i], needle);
    if (found) return found;
  }
  return [];
}

/** A link that asks the browser to open the filing at the quoted words. Browsers that can't do this open it at the top. */
export function quoteLink(url: string, quote: string) {
  const words = quote.trim().split(/\s+/).filter(Boolean);
  if (words.length < 4 || !SEC_DOCUMENT.test(url)) return url;
  const enc = (w: string[]) => encodeURIComponent(w.join(" ")).replace(/-/g, "%2D");
  // Eight opening words are enough to avoid matching an earlier, similar sentence.
  return words.length <= 13
    ? `${url}#:~:text=${enc(words)}`
    : `${url}#:~:text=${enc(words.slice(0, 8))},${enc(words.slice(-5))}`;
}
