import { publicExtractionJson } from "../engine/public-extraction.server";
import { MODELS } from "../engine/models";
import { secGet, htmlToPages, textWithPageMarkers } from "../engine/edgar.server";
import type { Filing } from "../engine/edgar.server";
import { normalizeQuote, verifyQuote } from "../engine/scoring";
import { extractionSchema, electionSchema, providerSchema } from "./types";
import type { Entity, Org, Edge, Extraction, Vote } from "./types";
import { entityId, normalisePerson, normaliseOrg } from "./resolution";
import { verifyElection, supportPercent } from "./verification";
export async function extractNetwork(
  filing: Filing,
  key: string,
  progress: (s: string) => Promise<void>,
  deepseekKey?: string,
) {
  const response = await publicExtractionJson(
    `Extract only publicly disclosed relationships from this public governance filing (proxy statement, annual report, 20-F, prospectus or fund report). Include every current director nominee and named executive officer. Do not infer undisclosed ties. Include current AND past boards, employers, funds from biographies. Every evidence_quote must be verbatim, 10–40 words, with page from the nearest [[PAGE n]] marker. Person evidence supports identity; role_evidence must separately support EACH role (including CEO, board chair, committee membership). Do not label all directors as compensation committee members. Affiliations must name the organisation and role in the quoted context. Mark past affiliations current:false. tenure_since_year=0 when unknown. independent reflects only disclosed independence. Family relationships may include employees explicitly disclosed. Related-party items must name the disclosed person, counterparty, amount_usd=0 if unknown, and description; do not infer control merely from a founder or director title. major_holders includes only beneficial owners of 5%+ with a disclosed numerical percentage; no unknown percentages or guesses. Output the provided JSON schema.`,
    textWithPageMarkers(filing),
    extractionSchema,
    providerSchema(extractionSchema),
    key,
    deepseekKey,
    MODELS.network,
    progress,
  );
  return { extracted: extractionSchema.parse(response.result), model: response.model };
}
export async function toSnapshot(
  extracted: Extraction,
  filing: Filing,
  analysed: { name: string; ticker: string }[],
) {
  const people = new Map<string, Entity>(),
    orgs = new Map<string, Org>();
  const edges: Edge[] = [];
  const analysedNames = new Map(analysed.map((o) => [normaliseOrg(o.name), o.ticker]));
  async function person(name: string) {
    const normalised_name = normalisePerson(name);
    if (normalised_name.split(" ").length < 2) return null;
    const id = await entityId("person", normalised_name);
    const p = { id, name, normalised_name };
    people.set(id, p);
    return p;
  }
  async function org(name: string, ticker: string | null = null) {
    const normalised_name = normaliseOrg(name);
    if (!normalised_name) return null;
    const id = await entityId("org", normalised_name);
    const o = {
      id,
      name,
      normalised_name,
      ticker: ticker ?? analysedNames.get(normalised_name) ?? null,
    };
    orgs.set(id, o);
    return o;
  }
  const company = await org(filing.company, filing.ticker);
  if (!company) throw new Error("The company identity was missing.");
  const pages = filing.pages.map(normalizeQuote);
  let total = 0,
    verified = 0;
  async function edge(
    source: Entity | null,
    target: Entity | null,
    source_type: Edge["source_type"],
    target_type: Edge["target_type"],
    edge_type: Edge["edge_type"],
    label: string,
    current: boolean,
    evidence_quote: string,
    page: number,
  ) {
    if (!source || !target) return;
    const [matched, corrected] = verifyQuote(evidence_quote, page, pages);
    const length = evidence_quote.trim().split(/\s+/).length;
    const ok = matched && length >= 10 && length <= 40;
    const id = await entityId(
      "edge",
      [filing.ticker, source.id, target.id, edge_type, label, evidence_quote].join("|"),
    );
    if (edges.some((e) => e.id === id)) return;
    total++;
    if (ok) verified++;
    edges.push({
      id,
      source_type,
      source_id: source.id,
      target_type,
      target_id: target.id,
      edge_type,
      label,
      current,
      evidence_quote,
      page: corrected,
      filing_url: filing.url,
      verified: ok,
      company_ticker: filing.ticker,
    });
  }
  for (const p of extracted.people) {
    const source = await person(p.name);
    for (const role of p.roles_at_company) {
      const evidence = p.role_evidence.find((e) => e.role.toLowerCase() === role.toLowerCase());
      const kind: Edge["edge_type"] = /committee/i.test(role)
        ? "committee_member_of"
        : /director|board|chair/i.test(role)
          ? "director_of"
          : "executive_of";
      await edge(
        source,
        company,
        "person",
        "org",
        kind,
        role,
        true,
        evidence?.evidence_quote ?? "",
        evidence?.page ?? 0,
      );
    }
    for (const a of p.other_affiliations)
      await edge(
        source,
        await org(a.organisation),
        "person",
        "org",
        "affiliated_with",
        a.role,
        a.current,
        a.evidence_quote,
        a.page,
      );
  }
  for (const f of extracted.family_relationships)
    await edge(
      await person(f.person_a),
      await person(f.person_b),
      "person",
      "person",
      "family_of",
      f.relationship,
      true,
      f.evidence_quote,
      f.page,
    );
  for (const t of extracted.related_party_transactions)
    await edge(
      await person(t.person),
      await org(t.counterparty_organisation),
      "person",
      "org",
      "related_party_with",
      t.description + (t.amount_usd ? ` · $${t.amount_usd}` : ""),
      true,
      t.evidence_quote,
      t.page,
    );
  for (const h of extracted.major_holders) {
    if (h.percent < 5 || h.percent > 100) continue;
    const normalised = normalisePerson(h.holder_name);
    const known = [...people.values()].find((p) => p.normalised_name === normalised);
    const holder = known ?? (await org(h.holder_name));
    await edge(
      holder,
      company,
      known ? "person" : "org",
      "org",
      "major_holder_of",
      `${h.percent}% beneficial ownership`,
      true,
      h.evidence_quote,
      h.page,
    );
  }
  return {
    people: [...people.values()],
    orgs: [...orgs.values()],
    edges,
    citations_total: total,
    citations_verified: verified,
  };
}
type Index = {
  form: string[];
  accessionNumber: string[];
  primaryDocument: string[];
  filingDate: string[];
  items?: string[];
};
export async function voteFilings(cik: string, agent: string, now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 3);
  const since = cutoff.toISOString().slice(0, 10);
  const submissions = (await (
    await secGet(`https://data.sec.gov/submissions/CIK${cik}.json`, agent)
  ).json()) as { filings: { recent: Index; files?: { name: string; filingTo: string }[] } };
  const indexes = [submissions.filings.recent];
  for (const f of submissions.filings.files ?? [])
    if (f.filingTo >= since)
      indexes.push(
        (await (await secGet(`https://data.sec.gov/submissions/${f.name}`, agent)).json()) as Index,
      );
  const all = new Map<string, { url: string; date: string; year: number }>();
  for (const index of indexes)
    for (let i = 0; i < index.form.length; i++) {
      const date = index.filingDate[i],
        acc = index.accessionNumber[i],
        doc = index.primaryDocument[i];
      if (
        index.form[i] !== "8-K" ||
        !date ||
        date < since ||
        date > now.toISOString().slice(0, 10) ||
        !acc ||
        !doc ||
        !/(^|[,;\s])5\.07($|[,;\s])/.test(index.items?.[i] ?? "")
      )
        continue;
      const url = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, "")}/${doc}`;
      all.set(url, { url, date, year: Number(date.slice(0, 4)) });
    }
  return [...all.values()].sort((a, b) => b.date.localeCompare(a.date));
}
export async function extractVotes(
  filing: { url: string; year: number },
  ticker: string,
  key: string,
  agent: string,
  progress: (s: string) => Promise<void>,
  deepseekKey?: string,
) {
  const pages = htmlToPages(await (await secGet(filing.url, agent)).text());
  const response = await publicExtractionJson(
    `Extract director ELECTION results only from Item 5.07. Year is ${filing.year}, the election year (not the proxy's fiscal year). Copy director names exactly as shown in the voting table. Return one row per elected nominee. Copy votes_for, votes_against, abstentions, broker_non_votes precisely as integer counts. If only withheld votes are reported, or a required count is unavailable, OMIT that row rather than inventing an against/zero count. A literal dash denoting zero may be read as zero but will still be independently checked. Do not extract proposals other than director elections. evidence_quote is a verbatim excerpt including the name and voting numbers (table line breaks are allowed). page comes from [[PAGE n]]. Never describe these as board-meeting votes.`,
    pages.map((p, i) => `[[PAGE ${i + 1}]]\n${p}`).join("\n\n"),
    electionSchema,
    providerSchema(electionSchema),
    key,
    deepseekKey,
    MODELS.shareholderVotes,
    progress,
  );
  const elections = electionSchema.parse(response.result).elections;
  const people: Entity[] = [];
  const votes: Vote[] = [];
  for (const e of elections) {
    if (e.year !== filing.year) continue;
    const normalised_name = normalisePerson(e.director);
    if (normalised_name.split(" ").length < 2) continue;
    const id = await entityId("person", normalised_name);
    people.push({ id, name: e.director, normalised_name });
    const [verified, page] = verifyElection(e, pages);
    votes.push({
      ticker,
      person_id: id,
      year: e.year,
      for: e.votes_for,
      against: e.votes_against,
      abstain: e.abstentions,
      broker_non_votes: e.broker_non_votes,
      support_pct: verified ? supportPercent(e.votes_for, e.votes_against) : null,
      filing_url: filing.url,
      verified,
      evidence_quote: e.evidence_quote,
      page,
    });
  }
  return { people, votes, model: response.model };
}
