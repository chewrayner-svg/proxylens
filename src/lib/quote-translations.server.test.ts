import { describe, expect, it, vi, beforeEach } from "vitest";
const claude = vi.hoisted(() => vi.fn());
vi.mock("./engine/claude.server", () => ({ highIntelligenceJson: claude }));
import { translateEvidence } from "./quote-translations.server";

const quote = "商标许可使用费的收费比例为1.5%。";
const report = { flags: [{ evidence_quote: quote }] };
beforeEach(() => { claude.mockReset(); claude.mockResolvedValue({ result: { translations: [{ index: 0, english: "The trademark licence fee rate is 1.5%." }] } }); });
describe("report-scoped translations", () => {
  it("caches public translations without modifying original evidence", async () => {
    const original = JSON.stringify(report);
    const a = await translateEvidence(report, "second-key", "PUBLIC-TEST");
    const b = await translateEvidence(report, "second-key", "PUBLIC-TEST");
    expect(a[quote]).toBe("The trademark licence fee rate is 1.5%.");
    expect(b).toEqual(a);
    expect(claude).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(report)).toBe(original);
  });
  it("never retains private evidence in the shared cache and only uses the second Claude key", async () => {
    await translateEvidence(report, "second-key");
    await translateEvidence(report, "second-key");
    expect(claude).toHaveBeenCalledTimes(2);
    expect(claude.mock.calls[0]?.[3]).toBe("second-key");
    expect(claude.mock.calls[0]?.[4]).toBe("second-key");
    expect(claude.mock.calls[0]?.[5]).toBe("claude-haiku-5-5");
  });
  it("rejects incomplete or mismatched translations", async () => {
    claude.mockResolvedValue({ result: { translations: [{ index: 9, english: "Unsupported translation." }] } });
    await expect(translateEvidence(report, "second-key")).rejects.toThrow("did not match");
  });
  it("does not call a model for English-only evidence", async () => {
    await expect(translateEvidence({ flags: [{ evidence_quote: "The board of directors has seven independent members." }] }, "second-key")).resolves.toEqual({});
    expect(claude).not.toHaveBeenCalled();
  });
});