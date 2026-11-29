// One-off point-in-time backtest: runs the existing pipeline on one historical SMCI proxy.
import { secGet, htmlToPages } from "@/lib/engine/edgar.server";
import { analyse } from "@/lib/engine/analyzer.server";
import { writeFileSync } from "fs";
const [date, acc, doc] = process.argv.slice(2) as [string, string, string];
const ua = process.env["SEC_USER_AGENT"]!; const key = process.env["anthrpic_API_Key_2"]!;
const url = `https://www.sec.gov/Archives/edgar/data/1375365/${acc.replaceAll("-", "")}/${doc}`;
const html = await (await secGet(url, ua)).text();
const f = { company: "Super Micro Computer, Inc.", ticker: "SMCI", cik: "1375365", form: "DEF 14A", filing_date: date, url, pages: htmlToPages(html), sic: 3571, source_type: "proxy" };
const t = Date.now();
const r = await analyse(f as never, key, async (m) => console.log(m), key);
writeFileSync(`src/data/backtest/SMCI-${date}.json`, JSON.stringify(r, null, 1));
console.log("DONE", date, (Date.now() - t) / 1000, r.score?.overall, r.score?.grade);
