import { describe, it, expect, vi } from "vitest";
import { analyseDocument } from "./document.server";
const claude = vi.hoisted(() => vi.fn());
vi.mock("../engine/claude.server", () => ({ highIntelligenceJson: claude }));
describe("confidential document routing", () => {
  it("only calls Haiku with key 2 and corrects citation pages deterministically", async () => {
    claude.mockResolvedValue({
      model: "claude-haiku-5-5",
      result: {
        summary: "Test agreement.",
        questions: ["a", "b", "c", "d", "e"],
        flags: [
          {
            category: "Board",
            severity: "positive",
            title: "Meetings",
            explanation: "Quarterly meetings.",
            policy_rule: "Meeting frequency",
            evidence_quote: "The board shall meet at least quarterly.",
            page: 1,
          },
        ],
      },
    });
    const report = await analyseDocument(
      ["Other clauses.", "The board shall meet at least quarterly."],
      "Test",
      "test-claude",
      false,
      "test-second",
    );
    expect(claude.mock.calls[0]?.[5]).toBe("claude-haiku-5-5");
    expect(claude.mock.calls[0]?.[4]).toBe("test-second");
    expect(report.flags[0]?.page).toBe(2);
    expect(report.meta.citations_verified).toBe(1);
    expect(report.meta.model).toBe("claude-haiku-5-5");
  });
  it("verifies Chinese confidential evidence without weakening exact matching", async () => {
    claude.mockResolvedValue({ model: "claude-haiku-5-5", result: {
      summary: "Document check.", questions: ["a", "b", "c", "d", "e"],
      flags: [{ category: "Board", severity: "medium", title: "Voting", explanation: "Voting requirement.", policy_rule: "Board voting", evidence_quote: "董事会通过议案须经三分之二董事同意", page: 1 }],
    } });
    const good = await analyseDocument(["董事会 通过议案须经三分之二董\n事同意"], "Chinese agreement", "unused", false, "second-key");
    expect(good.meta.citations_verified).toBe(1);
    const bad = await analyseDocument(["董事会通过议案须经二分之一董事同意"], "Chinese agreement", "unused", false, "second-key");
    expect(bad.meta.citations_verified).toBe(0);
  });
});
