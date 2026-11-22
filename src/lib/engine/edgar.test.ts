import { describe, expect, it } from "vitest";
import { htmlToPages } from "./edgar.server";
describe("htmlToPages", () => {
  it("splits on page-break-before and -after and strips tags", () => {
    const html = `<html><style>x{}</style><body><p>One &amp; <b>two</b></p><div style="page-break-after: always"></div><p>Three</p><p style="PAGE-BREAK-BEFORE:always">Four&#8217;s</p></body></html>`;
    expect(htmlToPages(html)).toEqual(["One &\ntwo", "Three", "Four’s"]);
  });
});
