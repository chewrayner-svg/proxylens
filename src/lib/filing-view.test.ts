import { describe, expect, it } from "vitest";
import { hasFilingView, locateQuote, quoteLink, type FilingPage } from "./filing-view";
import { readableBlocks, readablePages } from "./engine/filing-pages.server";
import { htmlToPages } from "./engine/edgar.server";

const url = "https://www.sec.gov/Archives/edgar/data/1/000000000000000001/proxy.htm";
const words = (pages: FilingPage[], quote: string, page: number) =>
  locateQuote(pages, quote, page).map((m) => [m.page, ([pages[m.page - 1]![m.block]!].flat()[m.cell] as string).slice(m.start, m.end)]);

describe("readable filing pages", () => {
  const html = `<div style="page-break-after:always"><p>One <b>bold</b> line</p></div><div style="page-break-after:always"> </div>
    <div style="page-break-after:always"><table><tr><td>Elon Musk</td><td>\u200b</td><td>$</td><td>12</td><td>%</td></tr></table><div>&#8226;</div><div>A point.</div></div>`;
  it("keeps the numbering the analysis used", () => {
    expect(readablePages(html, 2)).toHaveLength(htmlToPages(html).length);
    expect(readablePages(html, 2)).toEqual([["One bold line"], [["Elon Musk", "$12%"], "• A point."]]);
  });
  it("uses the saved page count to decide how a very long page was numbered", () => {
    const long = `<p>${"word ".repeat(4000)}</p><p>${"next ".repeat(500)}</p>`;
    expect(readablePages(long, 1)).toHaveLength(1);
    expect(readablePages(long, 99).length).toBeGreaterThan(1);
  });
  it("leaves out hidden data headers", () => {
    expect(readableBlocks("<?xml version='1.0'?><title>file_name</title><p>shown</p>")).toEqual(["shown"]);
    expect(readableBlocks("<ix:header><p>hidden</p></ix:header><p>shown</p>")).toEqual(["shown"]);
  });
});

describe("finding a quote", () => {
  const pages: FilingPage[] = [["Nothing here"], ["The Board’s chair, Ms. Lee,", "was appointed in 2018."], [["Fees", "$1.4 million"], "It continues"], ["onto the next page."]];
  it("marks it across lines, whatever the punctuation", () =>
    expect(words(pages, "Board's chair Ms. Lee, was appointed", 2)).toEqual([[2, "Board’s chair, Ms. Lee"], [2, "was appointed"]]));
  it("follows a page turn", () => expect(words(pages, "It continues onto the next", 3)).toEqual([[3, "It continues"], [4, "onto the next"]]));
  it("looks elsewhere when the cited page is wrong", () => expect(words(pages, "Fees $1.4 million", 1)).toEqual([[3, "Fees"], [3, "$1.4 million".slice(1)]]));
  it("marks nothing when the words are absent", () => expect(locateQuote(pages, "a sentence nobody wrote", 2)).toEqual([]));
});

describe("links to the filing", () => {
  it("points at the quoted words and escapes hyphens", () =>
    expect(quoteLink(url, "a long-term award was granted")).toBe(`${url}#:~:text=a%20long%2Dterm%20award%20was%20granted`));
  it("leaves other sites alone", () => expect(quoteLink("https://example.com/a", "one two three four")).toBe("https://example.com/a"));
  it("is offered only for a single readable SEC document", () => {
    expect(hasFilingView({ url })).toBe(true);
    expect(hasFilingView({ url, source_type: "limited" })).toBe(false);
    expect(hasFilingView({ url: "" })).toBe(false);
    expect(hasFilingView({ url: "https://www.sec.gov.example.com/Archives/edgar/data/1/1/a.htm" })).toBe(false);
  });
});
