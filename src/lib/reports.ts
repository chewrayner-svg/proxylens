import type { Report } from "./report-types";
import TSLA from "@/data/TSLA.json";
import NVDA from "@/data/NVDA.json";

// Add a company: drop its JSON in src/data and register it here.
export const REPORTS: Record<string, Report> = {
  TSLA: TSLA as Report,
  NVDA: NVDA as Report,
};
export const reportList = () => Object.values(REPORTS);
export const getReport = (t: string) => REPORTS[t.trim().toUpperCase()];

export function formatPay(usd: number) {
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(1)}bn`;
  return `$${(usd / 1e6).toFixed(1)}m`;
}
export function formatDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export const scoreTone = (v: number) => (v >= 80 ? "good" : v >= 60 ? "warn" : "bad");
export const highCount = (r: Report) => r.flags.filter((f) => f.severity === "high").length;
export const againstCount = (r: Report) => r.proposals.filter((p) => p.guidance === "Against").length;
