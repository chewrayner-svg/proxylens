import { describe, it, expect, vi } from "vitest";
import { analyseDocument } from "./document.server";
const claude = vi.hoisted(() => vi.fn());
vi.mock("../engine/claude.server", () => ({ highIntelligenceJson: claude }));
describe("confidential document routing", () => {
  it("only calls Sonnet with key 2 and corrects citation pages deterministically", async () => {
    claude.mockResolvedValue({
      model: "claude-sonnet-5-5",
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
    expect(claude.mock.calls[0]?.[5]).toBe("claude-sonnet-5-5");
    expect(claude.mock.calls[0]?.[4]).toBe("test-second");
    expect(report.flags[0]?.page).toBe(2);
    expect(report.meta.citations_verified).toBe(1);
    expect(report.meta.model).toBe("claude-sonnet-5-5");
  });
});
