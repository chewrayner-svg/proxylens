/**
 * Governance grades on the random sample, using the production analyser. Costs money: two Claude steps per filing.
 *   SEC_USER_AGENT="Name email" ANTHROPIC_API_KEY_2=... bun scripts/backtest-governance.ts --limit 30
 * Scores every sampled company that later withdrew its accounts or went bankrupt, plus two same-year companies
 * that did not. Results are saved after each filing, so rerunning continues where it stopped.
 * The company name is hidden from the model; executives' names are not.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { SampleRow } from "@/lib/accounting/backtest";
import { analyse, MODEL } from "@/lib/engine/analyzer.server";
import { htmlToPages, secGet, type Filing } from "@/lib/engine/edgar.server";
import { parseSic } from "@/lib/engine/sector";
import { hideCompany, pickCases, proxyDocument } from "@/lib/governance-backtest";
import { DEFAULT_POLICY } from "@/lib/house-policy/policy";
import { evaluateReport } from "@/lib/house-policy/evaluate";
import { severeConflicts } from "@/lib/report-ux";

const OUT = "src/data/backtest/governance-random.json";
const SEED = 20261223;
const flag = process.argv.indexOf("--limit");
const limit = flag < 0 ? NaN : Number(process.argv[flag + 1]);
if (!Number.isInteger(limit) || limit < 1)
  throw new Error("Pass --limit N: the most filings to analyse in this run.");
const userAgent = process.env["SEC_USER_AGENT"];
const key = process.env["ANTHROPIC_API_KEY_2"] || process.env["anthrpic_API_Key_2"];
if (!userAgent || !key) throw new Error("Set SEC_USER_AGENT and ANTHROPIC_API_KEY_2.");

type Result = {
  cik: string;
  company: string;
  asOf: string;
  failed: boolean;
  score: number;
  grade: string;
  areas: Record<string, number>;
  severeConflicts: string[];
  quotes: [verified: number, total: number];
};
type Output = { model: string; seed: number; results: Result[] };
const sample = JSON.parse(
  readFileSync("src/data/backtest/random-sample.json", "utf8"),
) as SampleRow[];
const output: Output = existsSync(OUT)
  ? (JSON.parse(readFileSync(OUT, "utf8")) as Output)
  : { model: MODEL, seed: SEED, results: [] };
if (output.model !== MODEL)
  throw new Error(`${OUT} was made with ${output.model}. Move it before running ${MODEL}.`);

const done = new Set(output.results.map((r) => r.cik));
const picks = pickCases(sample, 2, SEED);
const queue = picks.filter((p) => !done.has(p.cik)).slice(0, limit);
console.log(`${done.size} of ${picks.length} done; analysing ${queue.length}.`);
let failures = 0;
for (const pick of queue) {
  try {
    const submission = await (
      await secGet(`https://www.sec.gov/Archives/${pick.path}`, userAgent)
    ).text();
    const html = proxyDocument(submission);
    if (!html) throw new Error("No DEF 14A document in the submission.");
    const profile = (await (
      await secGet(`https://data.sec.gov/submissions/CIK${pick.cik}.json`, userAgent)
    ).json()) as { sic?: string };
    const filing: Filing = {
      company: "the Company",
      ticker: "HIDDEN",
      cik: pick.cik,
      form: "DEF 14A",
      filing_date: pick.asOf,
      url: `https://www.sec.gov/Archives/${pick.path}`,
      pages: hideCompany(htmlToPages(html), pick.company),
      sic: parseSic(profile.sic),
      source_type: "proxy",
    };
    const report = evaluateReport(await analyse(filing, key, undefined, key), DEFAULT_POLICY);
    output.results.push({
      cik: pick.cik,
      company: pick.company,
      asOf: pick.asOf,
      failed: pick.failed,
      score: report.score.overall,
      grade: report.score.grade,
      areas: report.score.by_category,
      severeConflicts: severeConflicts(report.flags).map((f) => f.title),
      quotes: [report.meta.citations_verified, report.meta.citations_total],
    });
    writeFileSync(OUT, JSON.stringify(output, null, 1) + "\n");
    console.log(pick.failed ? "failed " : "control", pick.company, report.score.grade);
  } catch (error) {
    failures++;
    console.error("Skipped", pick.company, error instanceof Error ? error.message : error);
    if (failures >= 5) throw new Error("Stopped after five failures. Finished results are saved.");
  }
}
const mean = (failed: boolean) => {
  const scores = output.results.filter((r) => r.failed === failed).map((r) => r.score);
  return scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "none";
};
console.log(`Average score: later failed ${mean(true)}, others ${mean(false)}.`);
