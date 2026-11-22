import { describe, expect, it } from "vitest";
import { score, verifyQuote, norm } from "./scoring";
import TSLA from "@/data/TSLA.json";
import NVDA from "@/data/NVDA.json";
import type { Report } from "@/lib/report-types";

describe("scoring port", () => {
  it.each([["TSLA", TSLA], ["NVDA", NVDA]])("reproduces the Python score for %s", (_t, r) => {
    const rep = r as Report;
    expect(score(rep)).toEqual(rep.score);
  });
  it("verifies quotes across smart punctuation and page breaks", () => {
    const pages = ["The Board’s view is — clear", "and the rest follows here today"].map(norm);
    expect(verifyQuote("The Board's view is - clear", 2, pages)).toEqual([true, 1]);
    expect(verifyQuote("view is clear and the rest", 1, pages)).toEqual([true, 1]);
    expect(verifyQuote("nothing like this exists anywhere", 1, pages)).toEqual([false, 1]);
  });
});
