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

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ReportRow = { ticker: string; status: "running" | "done" | "error"; message: string | null; report: Report | null; updated_at: string };

export const reportRowQuery = (ticker: string) =>
  queryOptions({
    queryKey: ["report-row", ticker],
    queryFn: async () => {
      const { data, error } = await supabase.from("reports").select("ticker,status,message,report,updated_at").eq("ticker", ticker).maybeSingle();
      if (error) throw error;
      return (data as ReportRow | null) ?? null;
    },
    refetchInterval: (q) => {
      const d = q.state.data;
      if (d?.status === "running") return 2000;
      // Keep polling while verified facts are still being added to a just-shown report.
      const pending = (d?.report as { facts_pending_at?: string } | null | undefined)?.facts_pending_at;
      return pending && Date.now() - Date.parse(pending) < 600000 ? 3000 : false;
    },
  });

/** All finished reports: database rows, with the bundled JSON files as fallback. */
export const allReportsQuery = queryOptions({
  queryKey: ["reports-done"],
  queryFn: async () => {
    const merged: Record<string, Report> = { ...REPORTS };
    try {
      const { data } = await supabase.from("reports").select("ticker,report").eq("status", "done");
      for (const r of data ?? []) if (r.report) merged[r.ticker] = r.report as unknown as Report;
    } catch { /* fall back to bundled reports */ }
    return Object.values(merged).sort((a, b) => a.meta.company.localeCompare(b.meta.company));
  },
});

export const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
