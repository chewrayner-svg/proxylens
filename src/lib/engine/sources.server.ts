import { parseSic } from "./sector";
import { secGet, htmlToPages, type Filing } from "./edgar.server";
import { isThinDocument, limitedReportPlan, parseOwnership, riskFactorPages, rechunkPages, governanceCandidates, partIIIHasGovernance, incorporation, selectGovernancePages, sourceLabel, UK_ID, type Submissions } from "./sources";

type Step = (m: string) => Promise<void>;
let tickerCache: { at: number; rows: { cik: number; name: string; ticker: string; exchange: string | null }[] } | null = null;

/** SEC ticker/exchange list, cached in server memory for a day. */
export async function secTickers(agent: string) {
  if (tickerCache && Date.now() - tickerCache.at < 86_400_000) return tickerCache.rows;
  const j = (await (await secGet("https://www.sec.gov/files/company_tickers_exchange.json", agent)).json()) as { data: [number, string, string, string | null][] };
  tickerCache = { at: Date.now(), rows: j.data.map(([cik, name, ticker, exchange]) => ({ cik, name, ticker, exchange })) };
  return tickerCache.rows;
}

export async function fetchSecSource(ticker: string, agent: string, onStep?: Step): Promise<Filing> {
  const row = (await secTickers(agent)).find((r) => r.ticker.toUpperCase() === ticker.toUpperCase());
  if (!row) throw new Error(`Unknown ticker: ${ticker}. It is not in SEC's company list; you can upload the company's annual report instead.`);
  const cik = String(row.cik).padStart(10, "0");
  const subs = (await (await secGet(`https://data.sec.gov/submissions/CIK${cik}.json`, agent)).json()) as Submissions;
  const candidates = governanceCandidates(subs);
  for (const c of candidates) {
    const url = `https://www.sec.gov/Archives/edgar/data/${row.cik}/${c.accession.replace(/-/g, "")}/${c.document}`;
    await onStep?.(`Found ${row.name}'s ${c.form} filed ${c.filing_date}. Downloading…`);
    const pages = rechunkPages(htmlToPages(await (await secGet(url, agent)).text()));
    if (c.needsPartIII && !partIIIHasGovernance(pages.join("\n"))) continue;
    if (isThinDocument(pages)) continue;
    const selected = selectGovernancePages(pages, c.source_type);
    return {
      company: row.name, ticker: ticker.toUpperCase(), cik, form: c.form, filing_date: c.filing_date, url, pages: selected,
      source_type: c.source_type, source_label: sourceLabel(c.source_type, c.form, c.filing_date),
      incorporation: incorporation(subs), exchange: row.exchange ?? "",
      sic: parseSic(subs.sic), sic_description: subs.sicDescription ?? "",
    };
  }
  return buildLimitedFiling(row, cik, subs, ticker, agent, onStep);
}

/** Last resort: a lower-confidence report from what SEC does hold (profile, insiders, 5% holders, risk factors). */
async function buildLimitedFiling(row: { cik: number; name: string; exchange: string | null }, cik: string, subs: Submissions, ticker: string, agent: string, onStep?: Step): Promise<Filing> {
  await onStep?.(`No governance filing found for ${row.name}. Building a limited report from its other SEC filings…`);
  const plan = limitedReportPlan(subs);
  const archive = (acc: string, doc: string) => `https://www.sec.gov/Archives/edgar/data/${row.cik}/${acc.replace(/-/g, "")}/${doc}`;
  const forms = new Set<string>(["SEC company profile"]);
  const pages: string[] = [[
    "SEC COMPANY PROFILE",
    `Company name: ${subs.name ?? row.name}`,
    `Exchange: ${row.exchange ?? "not listed in SEC data"}`,
    `State or country of incorporation: ${incorporation(subs) || "not stated"}`,
    `Filer category: ${subs.category ?? "not stated"}`,
    `Industry: ${subs.sicDescription ?? "not stated"}${subs.sic ? ` (SIC ${subs.sic})` : ""}`,
  ].join("\n")];
  const insiders = new Map<string, string>();
  for (const f of plan.insiders) {
    try {
      const xml = await (await secGet(archive(f.accession, f.document.replace(/^xsl[^/]+\//, "")), agent)).text();
      const o = parseOwnership(xml);
      if (o && !insiders.has(o.name)) insiders.set(o.name, `${o.title} (Form ${f.form} filed ${f.filing_date})`);
    } catch { /* one unreadable insider form must not block the report */ }
  }
  if (insiders.size) { forms.add("Forms 3/4"); pages.push(["INSIDERS REPORTED ON SEC FORMS 3 AND 4", ...[...insiders].map(([n, t]) => `${n}: ${t}`)].join("\n")); }
  const holders: string[] = [];
  for (const f of plan.holders) {
    try {
      const text = htmlToPages(await (await secGet(archive(f.accession, f.document), agent)).text()).join("\n").replace(/\s+/g, " ").slice(0, 1500);
      holders.push(`${f.form} filed ${f.filing_date}: ${text}`);
    } catch { /* skip */ }
  }
  if (holders.length) { forms.add("Schedules 13D/13G"); pages.push(["5% OR GREATER HOLDERS (SCHEDULE 13D/13G FILINGS)", ...holders].join("\n\n")); }
  // Report reads are only public for SEC archive URLs, so cite the latest filing used (or the latest filing at all).
  const r0 = plan.insiders[0] ?? plan.holders[0] ?? { accession: subs.filings.recent.accessionNumber[0] ?? "", document: subs.filings.recent.primaryDocument[0] ?? "" };
  if (!r0.accession) throw new Error(`SEC holds no filings for ${row.name}. You can upload the annual report instead.`);
  let url = archive(r0.accession, r0.document);
  if (plan.risk) {
    try {
      const riskUrl = archive(plan.risk.accession, plan.risk.document);
      const rf = riskFactorPages(rechunkPages(htmlToPages(await (await secGet(riskUrl, agent)).text())));
      if (rf.length) { forms.add(`${plan.risk.form} risk factors`); pages.push(...rf); url = riskUrl; }
    } catch { /* skip */ }
  }
  const basis = [...forms].join(", ");
  const today = new Date().toISOString().slice(0, 10);
  return {
    company: row.name, ticker: ticker.toUpperCase(), cik, form: "Limited SEC data", filing_date: plan.risk?.filing_date ?? today, url, pages,
    source_type: "limited", source_label: sourceLabel("limited", basis, today),
    incorporation: incorporation(subs), exchange: row.exchange ?? "",
    sic: parseSic(subs.sic), sic_description: subs.sicDescription ?? "",
  };
}

const CH = "https://api.company-information.service.gov.uk";
async function chFetch(url: string, key: string, accept = "application/json") {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const budget = await supabaseAdmin.rpc("claim_register_request");
  if (budget.error || !budget.data) throw new Error("Companies House request limit reached. Please wait five minutes.");
  const r = await fetch(url, { headers: { Authorization: "Basic " + btoa(key + ":"), Accept: accept }, redirect: "manual" });
  if (r.status >= 300 && r.status < 400) {
    const loc = r.headers.get("location");
    if (!loc) throw new Error("Companies House document redirect was empty.");
    return fetch(loc);
  }
  if (!r.ok) throw new Error(`Companies House (${r.status}): unable to read the annual report.`);
  return r;
}

export async function pdfToPages(bytes: Uint8Array) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).map((p) => p.replace(/[ \t]+/g, " ").trim());
}

export async function fetchUkAnnualReport(id: string, key: string, onStep?: Step): Promise<Filing> {
  if (!UK_ID.test(id)) throw new Error("Not a UK company identifier.");
  const number = id.slice(2);
  const profile = (await (await chFetch(`${CH}/company/${number}`, key)).json()) as { company_name: string; type?: string; jurisdiction?: string };
  const history = (await (await chFetch(`${CH}/company/${number}/filing-history?category=accounts&items_per_page=10`, key)).json()) as { items?: { date: string; description?: string; links?: { document_metadata?: string } }[] };
  const items = (history.items ?? []).filter((i) => i.links?.document_metadata).slice(0, 4);
  if (!items.length) throw new Error(`No annual accounts document is available for ${profile.company_name} at Companies House.`);
  let filing = items[0]!, pages: string[] = [], scanned = false;
  for (const item of items) {
    const raw = item.links!.document_metadata!;
    const metaUrl = raw.startsWith("http") ? raw : `https://document-api.company-information.service.gov.uk${raw}`;
    const meta = (await (await chFetch(metaUrl, key)).json()) as { links?: { document?: string }; resources?: Record<string, unknown> };
    if (!meta.links?.document) continue;
    await onStep?.(`Found ${profile.company_name}'s annual report filed ${item.date}. Downloading…`);
    if (meta.resources?.["application/xhtml+xml"]) {
      // Electronically filed (iXBRL) reports carry the full annual report as XHTML.
      pages = rechunkPages(htmlToPages(await (await chFetch(meta.links.document, key, "application/xhtml+xml")).text()));
    } else if (meta.resources?.["application/pdf"]) {
      await onStep?.("Extracting text from the annual report PDF…");
      pages = await pdfToPages(new Uint8Array(await (await chFetch(meta.links.document, key, "application/pdf")).arrayBuffer()));
    }
    if (pages.some((p) => p.length > 200)) { filing = item; break; }
    scanned = true;
    pages = [];
  }
  if (!pages.length) throw new Error(scanned
    ? `${profile.company_name}'s recent annual reports at Companies House are scanned images with no readable text. You can upload the annual report instead.`
    : `No readable annual report is available for ${profile.company_name} at Companies House. You can upload the annual report instead.`);
  return {
    company: profile.company_name, ticker: id, cik: "", form: "Annual report", filing_date: filing.date,
    url: `https://find-and-update.company-information.service.gov.uk/company/${number}/filing-history`,
    pages: selectGovernancePages(pages, "uk-annual-report"),
    source_type: "uk-annual-report", source_label: sourceLabel("uk-annual-report", "Annual report", filing.date),
    incorporation: profile.jurisdiction === "scotland" ? "Scotland" : profile.jurisdiction === "northern-ireland" ? "Northern Ireland" : "England and Wales",
    exchange: "UK plc",
  };
}

export async function fetchGovernanceSource(id: string, keys: { agent?: string; chKey?: string }, onStep?: Step) {
  if (UK_ID.test(id)) {
    if (!keys.chKey) throw new Error("The Companies House key is not configured.");
    return fetchUkAnnualReport(id, keys.chKey, onStep);
  }
  if (!keys.agent) throw new Error("SEC_USER_AGENT is not configured.");
  return fetchSecSource(id, keys.agent, onStep);
}
