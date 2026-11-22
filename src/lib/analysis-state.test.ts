import { describe, expect, it } from "vitest";
import { analysisState, missingConfiguration, STALE_MS } from "./analysis-state";

describe("analysis retry rules", () => {
  const now = Date.parse("2026-11-22T11:41:00Z");
  it("never blocks a fresh run with an error row", () => {
    expect(analysisState({ status: "error", updated_at: new Date(now).toISOString() }, now)).toBe("restart");
  });
  it("keeps completed reports cached", () => {
    expect(analysisState({ status: "done", updated_at: new Date(0).toISOString() }, now)).toBe("done");
  });
  it("does not duplicate an active run", () => {
    expect(analysisState({ status: "running", updated_at: new Date(now - 1000).toISOString() }, now)).toBe("running");
  });
  it("allows restart after ten minutes without progress", () => {
    expect(STALE_MS).toBe(600000);
    expect(analysisState({ status: "running", updated_at: new Date(now - 600000).toISOString() }, now)).toBe("restart");
  });
  it("requires SEC identification before a provider call", () => {
    expect(missingConfiguration({})).toContain("SEC_USER_AGENT is not configured.");
  });
});