// Readable pages for the evidence panel. Numbering must match htmlToPages, because findings cite those numbers.
import type { Block, FilingPage } from "../filing-view";
import { decode, htmlToPages, markPageBreaks, secGet, SENTINEL } from "./edgar.server";
import { rechunkPages, selectGovernancePages, type SourceType } from "./sources";

const BLOCK_TAG = /^(p|div|br|hr|li|ul|ol|h[1-6]|table|section|article|center|title|dt|dd|blockquote)$/;
/** Filings pad empty cells and lines with zero-width spaces. */
const tidy = (s: string) => decode(s).replace(/[\u200b\u2060\ufeff]/g, "").replace(/[\s\u00a0]+/g, " ").trim();
const MARKER = /^([•●■▪◦–—*]|\(?[0-9a-z]{1,3}[.)])$/i;

/** Filings often put "$", "%" and ")" in cells of their own; join them to their number. */
function joinCells(cells: string[]): string[] {
  const out: string[] = [];
  let prefix = "";
  for (const c of cells) {
    if (!c) continue;
    if (/^[$€£(]+$/.test(c)) prefix += c;
    else if (/^[)%]+$/.test(c) && out.length && !prefix) out[out.length - 1] += c;
    else { out.push(prefix + c); prefix = ""; }
  }
  if (prefix) out.push(prefix);
  return out;
}

export function readableBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let text = "", row: string[] | null = null;
  const endCell = () => { if (row) row.push(tidy(text)); text = ""; };
  const flush = () => {
    if (row) {
      endCell();
      const cells = joinCells(row);
      row = null;
      // A bullet and its sentence are laid out as a table row in most filings.
      if (cells.length === 2 && (cells[0] ?? "").length <= 3) blocks.push(cells.join(" "));
      else if (cells.length === 1) blocks.push(cells[0]!);
      else if (cells.length) blocks.push(cells);
      return;
    }
    const line = tidy(text);
    text = "";
    if (!line) return;
    // A bullet or footnote number often sits in its own box; put it back in front of its sentence.
    const before = blocks[blocks.length - 1];
    if (typeof before === "string" && MARKER.test(before)) blocks[blocks.length - 1] = `${before} ${line}`;
    else blocks.push(line);
  };
  // File details that a browser never shows on the page.
  const source = html.replace(/<\?[\s\S]*?\?>|<(ix:header|title|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  const tags = /<(\/?)([a-zA-Z][\w:-]*)\b[^>]*>/g;
  let last = 0;
  for (let m = tags.exec(source); m; m = tags.exec(source)) {
    text += source.slice(last, m.index);
    last = tags.lastIndex;
    const name = (m[2] ?? "").toLowerCase();
    if (name === "tr") { flush(); if (!m[1]) row = []; }
    else if (name === "td" || name === "th") {
      if (m[1]) endCell();
      else if (row) { if (text.trim()) endCell(); }
      else { flush(); row = []; }
    } else if (name === "table") flush();
    else if (BLOCK_TAG.test(name)) { if (row) text += " "; else flush(); }
  }
  text += source.slice(last);
  flush();
  return blocks;
}

/** `total` is the page count saved with the report, which tells us how its pages were numbered. */
export function readablePages(html: string, total: number, type: SourceType = "proxy"): FilingPage[] {
  const plain = htmlToPages(html);
  const numbered = plain.length === total ? plain : rechunkPages(plain);
  const kept = selectGovernancePages(numbered, type);
  const lines = (p: string): Block[] => p.split("\n");
  // Filings without page breaks are split by length instead, so only their plain text lines up.
  if (numbered !== plain) return kept.map((p) => (p ? lines(p) : []));
  // htmlToPages drops blank chunks; drop the same ones to keep the numbers aligned.
  const chunks = markPageBreaks(html).split(SENTINEL).filter((c) => decode(c.replace(/<[^>]+>/g, "\n")).trim());
  if (chunks.length !== kept.length) return kept.map((p) => (p ? lines(p) : []));
  return chunks.map((c, i) => (kept[i] ? readableBlocks(c) : []));
}

const cache = new Map<string, FilingPage[]>();
export async function filingPages(url: string, agent: string, total: number, type?: SourceType) {
  const saved = cache.get(url);
  if (saved) return saved;
  const pages = readablePages(await (await secGet(url, agent)).text(), total, type);
  if (cache.size >= 4) cache.delete(cache.keys().next().value!);
  cache.set(url, pages);
  return pages;
}
