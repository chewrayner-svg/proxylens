import { describe, expect, it } from "vitest";
import { formatPay, getReport, scoreTone } from "./reports";
describe("reports", () => {
  it("formats pay in bn/m", () => { expect(formatPay(158359009867)).toBe("$158.4bn"); expect(formatPay(36343830)).toBe("$36.3m"); });
  it("bands scores", () => { expect(scoreTone(80)).toBe("good"); expect(scoreTone(60)).toBe("warn"); expect(scoreTone(59)).toBe("bad"); });
  it("looks up tickers case-insensitively", () => { expect(getReport("nvda")?.score.grade).toBe("A"); expect(getReport("XYZ")).toBeUndefined(); });
});
