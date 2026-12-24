import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hasFilingView, type FilingPage } from "./filing-view";
import { publicClient } from "./public-client";
import type { Report } from "./report-types";

/** The text of the filing behind a finished public report. The address comes from the saved report, never from the caller. */
export const getFilingPages = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z.object({ ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.-]{0,9}$/) }).parse(d),
  )
  .handler(async ({ data }): Promise<{ pages: FilingPage[] }> => {
    const agent = process.env["SEC_USER_AGENT"];
    if (!agent) throw new Error("SEC filings cannot be read right now.");
    const { data: row, error } = await publicClient()
      .from("reports").select("report").eq("ticker", data.ticker).eq("status", "done").maybeSingle();
    if (error) throw new Error("Unable to read this report.");
    const { getReport } = await import("./reports");
    const report = (row?.report as unknown as Report | undefined) ?? getReport(data.ticker);
    if (!report || !hasFilingView(report.meta)) throw new Error("This report has no SEC filing to show.");
    const { filingPages } = await import("./engine/filing-pages.server");
    return { pages: await filingPages(report.meta.url, agent, report.meta.pages, report.meta.source_type) };
  });
