import { describe, expect, it } from "vitest";
import { evidenceQuotes, needsTranslation } from "./quote-translations";

describe("evidence translations", () => {
  it("identifies Chinese and other non-English quotes, not English governance evidence", () => {
    expect(needsTranslation("公司第五届董事会由七名董事组成")).toBe(true);
    expect(needsTranslation("Le conseil d'administration est composé de sept administrateurs indépendants.")).toBe(true);
    expect(needsTranslation("The board of directors has seven independent members.")).toBe(false);
  });
  it("collects and deduplicates original evidence, never translated text", () => {
    expect(evidenceQuotes({ flags: [{ evidence_quote: "原文" }], facts: { x: { evidence_quote: "原文" }, y: { evidence_quote: "另一个原文" } }, translations: { x: "English translation" } })).toEqual(["原文", "另一个原文"]);
  });
});