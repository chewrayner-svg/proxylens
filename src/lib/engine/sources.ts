// Pure governance-source selection and section extraction (shared by server code and tests).
export type SourceType = "proxy" | "annual-report-10k" | "foreign-20f" | "prospectus" | "fund" | "uk-annual-report" | "upload" | "foreign-40f" | "limited";
export type Submissions = {
  name?: string;
  entityType?: string;
  category?: string;
  sic?: string | number;
  sicDescription?: string;
  stateOfIncorporation?: string;
  stateOfIncorporationDescription?: string;
  addresses?: { business?: { stateOrCountryDescription?: string | null; country?: string | null } };
  filings: { recent: { form: string[]; accessionNumber: string[]; primaryDocument: string[]; filingDate: string[] } };
};
export type Candidate = { form: string; filing_date: string; accession: string; document: string; source_type: SourceType; needsPartIII?: boolean };

const FUND_FORMS = new Set(["N-2", "N-2/A", "N-CSR", "N-CSRS", "NPORT-P", "N-CEN", "497", "N-1A", "485BPOS"]);
const monthsBetween = (a: string, b: Date) => (b.getTime() - Date.parse(a)) / (30.44 * 86400000);

/** Ordered list of governance documents to try for a company, best first. */
export function governanceCandidates(s: Submissions, today = new Date()): Candidate[] {
  const r = s.filings.recent;
  const rows = r.form.map((form, i) => ({ form, filing_date: r.filingDate[i] ?? "", accession: r.accessionNumber[i] ?? "", document: r.primaryDocument[i] ?? "" }))
    .filter((x) => x.accession && x.document && x.filing_date);
  const first = (forms: string[]) => rows.find((x) => forms.includes(x.form));
  const isFund = rows.some((x) => FUND_FORMS.has(x.form));
  const out: Candidate[] = [];
  const add = (row: (typeof rows)[number] | undefined, source_type: SourceType, needsPartIII = false) => {
    if (row && !out.some((c) => c.accession === row.accession)) out.push({ ...row, source_type, ...(needsPartIII ? { needsPartIII } : {}) });
  };
  const proxy = first(["DEF 14A"]);
  if (proxy && monthsBetween(proxy.filing_date, today) <= 15) add(proxy, "proxy");
  if (isFund) {
    add(first(["424B4", "497", "N-2/A", "N-2"]), "fund");
    add(first(["N-CSR", "N-CSRS"]), "fund");
    add(proxy, "proxy");
    return out;
  }
  // Originals first: amendments are often exhibit-only, so they are tried only after the full annual report.
  add(first(["10-K"]), "annual-report-10k", true);
  add(first(["10-K/A"]), "annual-report-10k", true);
  add(first(["20-F"]), "foreign-20f");
  add(first(["40-F"]), "foreign-40f");
  add(first(["20-F/A"]), "foreign-20f");
  add(first(["40-F/A"]), "foreign-40f");
  add(first(["424B4", "S-1/A", "S-1", "F-1/A", "F-1"]), "prospectus");
  add(proxy, "proxy");
  return out;
}

/** True when a 10-K's Part III actually contains the governance disclosures rather than referring to the proxy. */
export function partIIIHasGovernance(text: string) {
  return /summary compensation table/i.test(text) && /(certain relationships|related[- ]party transactions)/i.test(text) && /item\s*10\b/i.test(text);
}

const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", E9: "Cayman Islands", D0: "Bermuda", D8: "British Virgin Islands", X0: "United Kingdom", F5: "Taiwan", L2: "Ireland", P7: "Netherlands", K3: "Israel" };
export function incorporation(s: Submissions) {
  const code = s.stateOfIncorporation ?? "";
  const named = (s.stateOfIncorporationDescription && s.stateOfIncorporationDescription !== code ? s.stateOfIncorporationDescription : "") || STATES[code] || code;
  if (named) return named;
  const country = s.addresses?.business?.country;
  return country ? `${country} (SEC lists no incorporation state; business address shown)` : "";
}

const HEADINGS: Record<SourceType, RegExp[]> = {
  proxy: [],
  "annual-report-10k": [/^item\s*1[0-4]\b/i, /^part\s*iii\b/i],
  "foreign-20f": [/^item\s*6\b/i, /^item\s*7\b/i, /^item\s*16g\b/i, /^directors,? senior management/i, /^major shareholders/i, /^corporate governance/i, /^compensation\b/i, /^board practices/i],
  prospectus: [/^management\b/i, /^executive (officer )?compensation/i, /^director compensation/i, /^certain relationships/i, /^principal (stockholders|shareholders)/i, /^description of (capital stock|share capital)/i, /^corporate governance/i, /^related[- ]party/i],
  fund: [/^management of the (fund|company)/i, /^(board of )?(trustees|directors)\b/i, /^investment (adviser|advisor|management agreement)/i, /^conflicts of interest/i, /^(summary of )?fees and expenses/i, /^management\b/i, /^control persons/i, /^principal (stockholders|shareholders)/i, /^certain relationships/i],
  "uk-annual-report": [/board of directors/i, /corporate governance/i, /directors'? remuneration/i, /remuneration (committee|report|policy)/i, /nomination(s)? committee/i, /audit committee/i, /related part(y|ies)/i, /directors'? report/i],
  "foreign-40f": [/^directors and (executive )?officers/i, /^executive compensation/i, /^corporate governance/i, /^audit committee/i, /^principal (shareholders|holders)/i, /^interest of management/i, /^board of directors/i, /^statement of (executive|corporate governance)/i],
  limited: [],
  upload: [/board of directors/i, /corporate governance/i, /remuneration/i, /related part(y|ies)/i, /directors'? report/i, /management/i, /major shareholders/i],
};
const KEY_PHRASES = /(summary compensation table|independent (non-executive )?director|beneficial(ly)? own|related[- ]party transaction|board of (directors|trustees)|remuneration committee|chief executive officer|advisory agreement|management fee)/i;

/**
 * Keep only governance-relevant pages of very long documents. Unselected pages become empty strings
 * so [[PAGE n]] numbering (and quote verification) is unchanged.
 */
export function selectGovernancePages(pages: string[], type: SourceType, maxChars = 600_000): string[] {
  const total = pages.reduce((n, p) => n + p.length, 0);
  if (type === "proxy" || type === "limited" || (pages.length <= 80 && total <= maxChars)) return pages;
  const heads = HEADINGS[type];
  const isHeadingPage = (p: string) => p.split("\n").some((l) => l.length < 140 && heads.some((h) => h.test(l.trim())));
  const keep = new Set<number>();
  const tocLimit = Math.max(3, Math.floor(pages.length * 0.04));
  let span = 10;
  for (;;) {
    keep.clear();
    pages.forEach((p, i) => {
      const headingLines = p.split("\n").filter((l) => l.length < 140 && heads.some((h) => h.test(l.trim()))).length;
      const toc = i < tocLimit && (headingLines > 4 || /table of contents|^contents$/im.test(p));
      if (toc) return;
      if (isHeadingPage(p)) for (let k = i; k < Math.min(pages.length, i + span); k++) keep.add(k);
      else if (KEY_PHRASES.test(p)) keep.add(i);
    });
    const size = [...keep].reduce((n, i) => n + (pages[i]?.length ?? 0), 0);
    if (size <= maxChars || span <= 2) break;
    span = Math.max(2, Math.floor(span / 2));
  }
  let size = 0;
  return pages.map((p, i) => {
    if (!keep.has(i) || size + p.length > maxChars) return "";
    size += p.length;
    return p;
  });
}

export function sourceLabel(type: SourceType | undefined, form: string, date: string) {
  switch (type) {
    case "annual-report-10k": return `No current proxy statement: analysis based on Form ${form} Part III filed ${date}`;
    case "foreign-20f": return `Foreign private issuer: analysis based on Form ${form} filed ${date}`;
    case "prospectus": return `No proxy statement yet: analysis based on the IPO prospectus (${form}) filed ${date}`;
    case "fund": return `Registered fund: analysis based on the fund's ${form} filed ${date}`;
    case "uk-annual-report": return `Annual report filed at Companies House ${date}`;
    case "foreign-40f": return `Canadian issuer: analysis based on Form ${form} filed ${date}`;
    case "limited": return `Limited report: no governance filing found; based on ${form}`;
    case "upload": return `Analysis based on an annual report uploaded by a user on ${date}; not fetched from an official register`;
    default: return "";
  }
}
export const UK_ID = /^GB[A-Z0-9]{8}$/;
export const UPLOAD_ID = /^X-[A-Z0-9]{1,8}$/;
/** Same company and document give the same ID; any other upload gets its own, so uploads never replace each other. Eight characters is the limit in the database read policy. */
export async function uploadId(company: string, pages: string[]): Promise<string> {
  const name = company.normalize("NFKC").toUpperCase().replace(/\s+/g, " ").trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([name, pages])));
  const number = new DataView(digest).getBigUint64(0) % 36n ** 8n;
  return "X-" + number.toString(36).toUpperCase().padStart(8, "0");
}

/** Filings without CSS page breaks arrive as one huge "page"; split them into ~4k-character sections for page markers. */
export function rechunkPages(pages: string[], size = 4000): string[] {
  if (!pages.some((p) => p.length > size * 4)) return pages;
  const out: string[] = [];
  for (const page of pages) {
    let buf = "";
    for (const line of page.split("\n")) {
      if (buf.length + line.length > size && buf) { out.push(buf); buf = ""; }
      buf += (buf ? "\n" : "") + line;
    }
    if (buf) out.push(buf);
  }
  return out;
}

const INSIDER_FORMS = new Set(["3", "4", "3/A", "4/A"]);
const HOLDER_FORMS = new Set(["SC 13D", "SC 13G", "SC 13D/A", "SC 13G/A", "SCHEDULE 13D", "SCHEDULE 13G", "SCHEDULE 13D/A", "SCHEDULE 13G/A"]);
const RISK_FORMS = ["10-K", "20-F", "40-F", "10-Q", "10-K/A", "20-F/A"];
/** Filings used for a limited report when no governance document exists. */
export function limitedReportPlan(s: Submissions) {
  const r = s.filings.recent;
  const rows = r.form.map((form, i) => ({ form, filing_date: r.filingDate[i] ?? "", accession: r.accessionNumber[i] ?? "", document: r.primaryDocument[i] ?? "" })).filter((x) => x.accession && x.document);
  return {
    insiders: rows.filter((x) => INSIDER_FORMS.has(x.form)).slice(0, 12),
    holders: rows.filter((x) => HOLDER_FORMS.has(x.form)).slice(0, 8),
    risk: rows.find((x) => RISK_FORMS.includes(x.form)) ?? null,
  };
}
/** Owner name and title from a Form 3/4 XML document. */
export function parseOwnership(xml: string) {
  const tag = (t: string) => xml.match(new RegExp(`<${t}>\\s*(?:<value>)?([^<]*)`, "i"))?.[1]?.trim() ?? "";
  const name = tag("rptOwnerName");
  if (!name) return null;
  const roles = [tag("isDirector").match(/^(1|true)$/i) && "Director", tag("officerTitle"), tag("isTenPercentOwner").match(/^(1|true)$/i) && "10% owner", tag("otherText")].filter(Boolean);
  return { name, title: roles.join(", ") || "Reporting person" };
}
/** Pages that carry the risk-factor section of an annual or quarterly report. */
export function riskFactorPages(pages: string[], max = 15) {
  const start = pages.findIndex((p, i) => i > 2 && /^\s*(item\s*1a\.?\s*)?risk factors\s*$/im.test(p));
  return start < 0 ? [] : pages.slice(start, start + max);
}

/** Too little text to assess governance (e.g. an exhibit-only amendment): try the next candidate. */
export const isThinDocument = (pages: string[]) => pages.reduce((n, p) => n + p.length, 0) < 30_000;
