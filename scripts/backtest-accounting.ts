/**
 * Point-in-time backtest of the accounting checks. Uses only free SEC data, no AI and no keys.
 *   SEC_USER_AGENT="Name email" bun scripts/backtest-accounting.ts
 * Writes src/data/backtest/accounting.json (read by the site) and random-sample.json (every sampled company).
 * Responses are cached in the system temp folder, so an interrupted run resumes.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assessAccounting, type AccountingAssessment } from "@/lib/accounting/assess";
import { addMonths, filingRows, type FilingColumns, type FilingRow } from "@/lib/accounting/events";
import { METRICS, type CompanyFacts } from "@/lib/accounting/xbrl";
import { parseSic } from "@/lib/engine/sector";
import { seededShuffle, summarise, type SampleRow } from "@/lib/accounting/backtest";

const SEED = 20261223;
const YEARS = Array.from({ length: 10 }, (_, i) => 2015 + i);
const PER_YEAR = 100;
const OUTCOME_MONTHS = 24;
const BLANK_CHECK = 6770;
const TODAY = new Date().toISOString().slice(0, 10);
const userAgent = process.env["SEC_USER_AGENT"];
if (!userAgent) throw new Error("Set SEC_USER_AGENT to a name and contact email.");
const CACHE = join(tmpdir(), "proxylens-sec-backtest");
mkdirSync(CACHE, { recursive: true });

let slot = 0;
async function download(url: string): Promise<string | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    slot = Math.max(Date.now(), slot + 130);
    await new Promise((done) => setTimeout(done, Math.max(0, slot - Date.now())));
    try {
      const response = await fetch(url, { headers: { "User-Agent": userAgent as string } });
      if (response.status === 404) return null;
      if (response.ok) return await response.text();
    } catch {
      // Network failures retry with the same back-off as 429 and 5xx.
    }
    await new Promise((done) => setTimeout(done, 2000 * 2 ** attempt));
  }
  throw new Error(`SEC did not answer for ${url}`);
}
async function cached<T>(name: string, load: () => Promise<T>): Promise<T> {
  const path = join(CACHE, name);
  if (existsSync(path)) return JSON.parse(readFileSync(path, "utf8")) as T;
  const result = await load();
  writeFileSync(path, JSON.stringify(result));
  return result;
}

type History = { name: string; sic: number | null; rows: FilingRow[] };
const history = (cik: string) =>
  cached<History | null>(`history-${cik}.json`, async () => {
    const body = await download(`https://data.sec.gov/submissions/CIK${cik}.json`);
    if (!body) return null;
    const json = JSON.parse(body) as {
      name: string;
      sic?: string;
      filings: { recent: FilingColumns; files: { name: string }[] };
    };
    const rows = filingRows(json.filings.recent);
    for (const file of json.filings.files) {
      const older = await download(`https://data.sec.gov/submissions/${file.name}`);
      if (older) rows.push(...filingRows(JSON.parse(older) as FilingColumns));
    }
    // Only the forms the checks and outcomes use; banks can have tens of thousands of other rows.
    const relevant = rows.filter((r) => /^(8-K|(NT )?10-[KQ](\/A)?)$/.test(r.form));
    return { name: json.name, sic: parseSic(json.sic), rows: relevant };
  });
const USED_TAGS = new Set<string>(Object.values(METRICS).flat());
const companyFacts = (cik: string) =>
  cached<CompanyFacts | null>(`facts-${cik}.json`, async () => {
    const body = await download(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
    if (!body) return null;
    const json = JSON.parse(body) as CompanyFacts;
    const gaap = Object.entries(json.facts?.["us-gaap"] ?? {}).filter(([tag]) =>
      USED_TAGS.has(tag),
    );
    return {
      cik: json.cik,
      entityName: json.entityName,
      facts: { "us-gaap": Object.fromEntries(gaap) },
    };
  });

async function assess(cik: string, asOf: string): Promise<AccountingAssessment | null> {
  const [past, facts] = await Promise.all([history(cik), companyFacts(cik)]);
  if (!past) return null;
  return assessAccounting({
    cik,
    company: past.name,
    sic: past.sic,
    facts,
    filings: past.rows,
    filingsCoveredFrom: "0000-01-01",
    asOf,
  });
}
const flaggedIds = (a: AccountingAssessment) =>
  a.checks.filter((c) => c.status === "flagged").map((c) => c.id);
const clearIds = (a: AccountingAssessment) =>
  a.checks.filter((c) => c.status === "clear").map((c) => c.id);

type Candidate = { cik: string; filed: string; path: string };
const candidates = (year: number) =>
  cached<Candidate[]>(`index-paths-${year}.json`, async () => {
    const found: Candidate[] = [];
    for (const quarter of [1, 2, 3, 4]) {
      const index = await download(
        `https://www.sec.gov/Archives/edgar/full-index/${year}/QTR${quarter}/form.idx`,
      );
      for (const line of (index ?? "").split("\n")) {
        const m = /^DEF 14A\s.*?\s{2,}(\d+)\s+(\d{4}-\d{2}-\d{2})\s+(edgar\/\S+)/.exec(line);
        if (m?.[1] && m[2] && m[3])
          found.push({ cik: m[1].padStart(10, "0"), filed: m[2], path: m[3] });
      }
    }
    return found;
  });

async function sampleYear(year: number, taken: Set<string>) {
  const seen = new Set<string>();
  const pool = seededShuffle(await candidates(year), SEED + year).filter((c) => {
    if (seen.has(c.cik) || taken.has(c.cik)) return false;
    seen.add(c.cik);
    return addMonths(c.filed, OUTCOME_MONTHS) <= TODAY;
  });
  const rows: SampleRow[] = [];
  const excluded = { notOperating: 0, blankCheck: 0 };
  // Parallel batches keep the sample deterministic: acceptance follows shuffled order, not reply order.
  for (let i = 0; i < pool.length && rows.length < PER_YEAR; i += 12) {
    const batch = await Promise.all(
      pool.slice(i, i + 12).map(async (c) => ({ c, past: await history(c.cik) })),
    );
    for (const { c, past } of batch) {
      if (rows.length >= PER_YEAR) break;
      const start = addMonths(c.filed, -24);
      const operating = past?.rows.some(
        (r) => /^10-K/.test(r.form) && r.filed > start && r.filed <= c.filed,
      );
      if (!past || !operating) {
        excluded.notOperating++;
        continue;
      }
      if (past.sic === BLANK_CHECK) {
        excluded.blankCheck++;
        continue;
      }
      const end = addMonths(c.filed, OUTCOME_MONTHS);
      const first = (item: string) =>
        past.rows
          .filter(
            (r) =>
              r.form === "8-K" && r.items.includes(item) && r.filed > c.filed && r.filed <= end,
          )
          .map((r) => r.filed)
          .sort()[0] ?? null;
      rows.push({
        cik: c.cik,
        company: past.name,
        asOf: c.filed,
        path: c.path,
        level: "not_assessed",
        flagged: [],
        clear: [],
        withdrawn: first("4.02"),
        bankrupt: first("1.03"),
      });
    }
  }
  for (let i = 0; i < rows.length; i += 6)
    await Promise.all(
      rows.slice(i, i + 6).map(async (row) => {
        const result = await assess(row.cik, row.asOf);
        if (!result) return;
        row.level = result.level;
        row.flagged = flaggedIds(result);
        row.clear = clearIds(result);
      }),
    );
  rows.forEach((r) => taken.add(r.cik));
  console.log(year, "eligible", rows.length, "excluded", JSON.stringify(excluded));
  return { rows, excluded };
}

type Phase0Entry = { company: string; ticker: string | null; url: string };
const phase0 = JSON.parse(readFileSync("src/data/backtest/phase0.json", "utf8")) as {
  cases: { id: string; name: string; as_of: string; blowup: Phase0Entry; peers: Phase0Entry[] }[];
};
const cikOf = (url: string) => (/\/edgar\/data\/(\d+)\//.exec(url)?.[1] ?? "").padStart(10, "0");
const cases = [];
for (const c of phase0.cases) {
  const run = async (e: Phase0Entry) => {
    const result = await assess(cikOf(e.url), c.as_of);
    return {
      name: e.ticker ?? c.name,
      level: result?.level ?? "not_assessed",
      flagged: result ? flaggedIds(result) : [],
      completed: result?.completed ?? 0,
    };
  };
  cases.push({
    id: c.id,
    name: c.name,
    asOf: c.as_of,
    failed: await run(c.blowup),
    peers: await Promise.all(c.peers.map(run)),
  });
}
for (const c of cases)
  console.log(c.id, JSON.stringify(c.failed), c.peers.map((p) => `${p.name}:${p.level}`).join(" "));

const taken = new Set<string>();
const sample: SampleRow[] = [];
const excluded = { notOperating: 0, blankCheck: 0 };
for (const year of YEARS) {
  const result = await sampleYear(year, taken);
  sample.push(...result.rows);
  excluded.notOperating += result.excluded.notOperating;
  excluded.blankCheck += result.excluded.blankCheck;
}
const random = summarise(sample);
writeFileSync(
  "src/data/backtest/accounting.json",
  JSON.stringify(
    { run: TODAY, seed: SEED, years: [2015, 2024], excluded, random, cases },
    null,
    1,
  ) + "\n",
);
writeFileSync(
  "src/data/backtest/random-sample.json",
  `[\n${sample.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`,
);
console.log(JSON.stringify(random, null, 1));
