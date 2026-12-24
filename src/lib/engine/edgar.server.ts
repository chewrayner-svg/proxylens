import { parseSic } from "./sector";
// Port of app/edgar.py for the Worker runtime (no BeautifulSoup: regex-based equivalent).
export type Filing = {
  company: string;
  ticker: string;
  cik: string;
  form: string;
  filing_date: string;
  url: string;
  pages: string[];
  source_type?: import("./sources").SourceType;
  source_label?: string;
  incorporation?: string;
  exchange?: string;
  sic?: number | null;
  sic_description?: string;
};

export async function secGet(url: string, userAgent: string) {
  const r = await fetch(url, {
    headers: { "User-Agent": userAgent, "Accept-Encoding": "gzip, deflate" },
  });
  if (!r.ok) throw new Error(`SEC EDGAR returned ${r.status} for ${new URL(url).pathname}`);
  return r;
}

export async function lookup(
  ticker: string,
  userAgent: string,
): Promise<{ cik: string; company: string }> {
  const map = (await (
    await secGet("https://www.sec.gov/files/company_tickers.json", userAgent)
  ).json()) as Record<string, { cik_str: number; ticker: string; title: string }>;
  const row = Object.values(map).find(
    (r) => r.ticker.toUpperCase() === ticker.toUpperCase().trim(),
  );
  if (!row)
    throw new Error(
      `Unknown ticker: ${ticker}. ProxyLens covers US-listed companies that file with the SEC.`,
    );
  return { cik: String(row.cik_str).padStart(10, "0"), company: row.title };
}

export async function latestProxyUrl(cik: string, userAgent: string) {
  const j = (await (
    await secGet(`https://data.sec.gov/submissions/CIK${cik}.json`, userAgent)
  ).json()) as {
    sic?: string | number;
    sicDescription?: string;
    filings: {
      recent: {
        form: string[];
        accessionNumber: string[];
        primaryDocument: string[];
        filingDate: string[];
      };
    };
  };
  const rec = j.filings.recent;
  const i = rec.form.findIndex((f) => f === "DEF 14A");
  if (i < 0) throw new Error("This company has no proxy statement; ProxyLens will use its other SEC filings.");
  const accession = rec.accessionNumber[i],
    date = rec.filingDate[i],
    document = rec.primaryDocument[i];
  if (!accession || !date || !document) throw new Error("The SEC filing index is incomplete.");
  const acc = accession.replace(/-/g, "");
  return {
    form: "DEF 14A",
    filing_date: date,
    sic: j.sic ?? null,
    sic_description: j.sicDescription ?? "",
    url: `https://www.sec.gov/Archives/edgar/data/${parseInt(cik, 10)}/${acc}/${document}`,
  };
}

const ENT: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  bull: "•",
  middot: "·",
  reg: "®",
  trade: "™",
  copy: "©",
  sect: "§",
  para: "¶",
  dagger: "†",
  Dagger: "‡",
  deg: "°",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  eacute: "é",
  egrave: "è",
  uuml: "ü",
  ouml: "ö",
  auml: "ä",
  ccedil: "ç",
  ntilde: "ñ",
  zwj: "",
  zwnj: "",
  shy: "",
};
export function decode(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(n);
      } catch {
        return m;
      }
    }
    return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  });
}

export const SENTINEL = "\u2063PAGEBREAK\u2063";
const VOID = new Set([
  "br",
  "hr",
  "img",
  "input",
  "meta",
  "link",
  "col",
  "area",
  "base",
  "wbr",
  "source",
]);

/** Insert a sentinel into filing HTML at every CSS page break. */
export function markPageBreaks(html: string): string {
  html = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  // Insert sentinels: before the element for page-break-before, after its closing tag for page-break-after.
  const out: string[] = [];
  const stack: { name: string; after: boolean }[] = [];
  const tagRe = /<\/?([a-zA-Z][\w:-]*)\b[^>]*?>/g;
  let last = 0,
    m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    out.push(html.slice(last, m.index));
    last = tagRe.lastIndex;
    const raw = m[0],
      name = m[1]?.toLowerCase();
    if (!name) continue;
    if (raw[1] === "/") {
      out.push(raw);
      for (let k = stack.length - 1; k >= 0; k--)
        if (stack[k]?.name === name) {
          const [e] = stack.splice(k);
          if (e?.after) out.push(SENTINEL);
          for (const x of stack.splice(k)) if (x.after) out.push(SENTINEL);
          break;
        }
      continue;
    }
    const style = /style\s*=\s*("([^"]*)"|'([^']*)')/i.exec(raw);
    const s = style ? (style[2] ?? style[3] ?? "") : "";
    const pb = /page-break-(before|after)\s*:\s*always/i.test(s);
    const before = pb && /page-break-before/i.test(s);
    const after = pb && !before;
    if (before) out.push(SENTINEL);
    out.push(raw);
    const selfClose = VOID.has(name) || raw.endsWith("/>");
    if (selfClose) {
      if (after) out.push(SENTINEL);
    } else stack.push({ name, after });
  }
  out.push(html.slice(last));
  return out.join("");
}

/** Split filing HTML on CSS page breaks and return clean text per page (mirrors html_to_pages). */
export function htmlToPages(html: string): string[] {
  // get_text("\n"): every tag boundary becomes a newline.
  const text = decode(markPageBreaks(html).replace(/<[^>]+>/g, "\n"));
  const pages: string[] = [];
  for (const chunk of text.split(SENTINEL)) {
    const lines = chunk.split(/\r?\n|\r/).map((l) => l.replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, ""));
    let cleaned = lines.filter(Boolean).join("\n");
    cleaned = cleaned.replace(/\n{3,}/g, "\n\n");
    if (cleaned.trim()) pages.push(cleaned);
  }
  return pages;
}

export async function fetchLatestProxy(
  ticker: string,
  userAgent: string,
  onStep?: (m: string) => Promise<void>,
): Promise<Filing> {
  const { cik, company } = await lookup(ticker, userAgent);
  const p = await latestProxyUrl(cik, userAgent);
  await onStep?.(`Found ${company}'s ${p.form} filed ${p.filing_date}. Downloading…`);
  const html = await (await secGet(p.url, userAgent)).text();
  return { company, ticker: ticker.toUpperCase(), cik, ...p, sic: parseSic(p.sic), pages: htmlToPages(html) };
}

export const textWithPageMarkers = (f: Filing) =>
  f.pages.flatMap((p, i) => (p ? [`[[PAGE ${i + 1}]]\n${p}`] : [])).join("\n\n");
