import { sectorForSic, SECTOR_LABELS } from "./sector";
// Port of app/analyzer.py: Claude call (streamed), citation verification and scoring.
import { POLICY, policyText } from "./policy";
import { CATEGORIES, SEVERITIES, score, normalizeQuote, verifyQuote, SCORING_VERSION, OUTCOMES_CATEGORY } from "./scoring";
import { outcomesSchema, verifyOutcomes, outcomesFlags } from "./outcomes";
import { textWithPageMarkers, type Filing } from "./edgar.server";
import { extractPublicFacts } from "../house-policy/facts.server";
import { evaluateReport } from "../house-policy/evaluate";
import { DEFAULT_POLICY } from "../house-policy/policy";
import type { Report } from "../report-types";
import { MODELS } from "./models";
import { highIntelligenceJson } from "./claude.server";

export const MODEL = MODELS.proxy;
const _str = { type: "string" },
  _int = { type: "integer" },
  _bool = { type: "boolean" };
const obj = (props: Record<string, unknown>) => ({
  type: "object",
  properties: props,
  required: Object.keys(props),
  additionalProperties: false,
});

export const SCHEMA = obj({
  company_summary: _str,
  board: obj({
    ceo_is_chair: _bool,
    has_lead_independent_director: _bool,
    directors: {
      type: "array",
      items: obj({
        name: _str,
        role: _str,
        independent: _bool,
        tenure_years: _int,
        other_public_boards: _int,
        note: _str,
      }),
    },
  }),
  pay: obj({ ceo_name: _str, ceo_total_pay_usd: _int, summary: _str }),
  outcomes: obj({
    tsr: { anyOf: [obj({ company_tsr: { type: "number" }, peer_group_tsr: { type: "number" }, period_years: _int, end_year: _int, peer_group: _str, evidence_quote: _str, page: _int }), { type: "null" }] },
    activism: { type: "array", items: obj({ description: _str, evidence_quote: _str, page: _int }) },
    say_on_pay: { anyOf: [obj({ support_pct: { type: "number" }, year: _int, evidence_quote: _str, page: _int }), { type: "null" }] },
  }),
  key_person: obj({
    person: _str,
    dependency_level: { type: "string", enum: ["high", "medium", "low"] },
    succession_plan_disclosed: _bool,
    summary: _str,
    evidence_quote: _str,
    page: _int,
  }),
  flags: {
    type: "array",
    items: obj({
      category: { type: "string", enum: [...CATEGORIES] },
      severity: { type: "string", enum: [...SEVERITIES] },
      title: _str,
      explanation: _str,
      policy_rule: _str,
      evidence_quote: _str,
      page: _int,
    }),
  },
  proposals: {
    type: "array",
    items: obj({
      number: _str,
      title: _str,
      board_recommendation: _str,
      guidance: { type: "string", enum: ["For", "Against", "Case by case"] },
      rationale: _str,
      page: _int,
    }),
  },
});

export const SYSTEM = `You are ProxyLens, an independent corporate governance analyst. You read a company's governance filing (usually a proxy statement; otherwise an annual report, 20-F, prospectus or fund report)
and produce an evidence-based governance assessment for ordinary shareholders who are voting their own shares.

Apply this published voting policy consistently:
${policyText()}

Rules:
- Every flag and the key-person assessment must be backed by a short VERBATIM quote (10-40 words) copied exactly
  from the filing text, plus the page number from the nearest preceding [[PAGE n]] marker. Copy the quote character
  for character; do not paraphrase, merge sentences or fix typos. If you cannot find supporting text, do not raise the flag.
- Include positive findings (severity "positive") where the company does well, so the assessment is balanced.
- Extract outcomes as structured facts; do not generate flags in "Outcomes & board effectiveness" yourself: code applies the thresholds.
- For outcomes.tsr, use the Pay versus Performance table's company and peer-group cumulative TSR per $100 for the longest period (usually the latest row covering five years). Preserve decimals exactly; identify the period, end year and peer group. Do not substitute net income, annual returns, broad market indices or pay figures. Copy the table heading and cells verbatim in the evidence quote, including both TSR figures. Use null if no comparable peer-group TSR is disclosed.
- Extract any disclosed activist campaign, settlement or cooperation agreement into outcomes.activism, including activist identity and board changes in the description. Empty array if absent. A Schedule 13D or an activist investor's appearance in the ownership table alone is NOT a campaign: the quote must explicitly describe activism, a campaign, agreement or board intervention. Quotes must be verbatim, not allegations invented from performance.
- Extract the last say-on-pay support percentage and vote year into outcomes.say_on_pay; null if not disclosed. Do not confuse it with an equity-plan vote or a pay-frequency vote.
- Generate qualitative flags only in Pay (pay design), Conflicts (related-party judgement), or Responsiveness (qualitative board response). Do NOT generate structural rule flags for independence, tenure, overboarding, attendance, CEO/chair, control, auditor, say-on-pay, TSR, activism or succession: verified structured facts and policy code decide these. Keep explanations as source-backed qualitative context.
- Name the specific policy rule each flag relates to in policy_rule.
- List every director nominee. Use 0 for unknown integers; never guess numbers that are not disclosed.
- For ceo_total_pay_usd use the Summary Compensation Table total for the most recent year (0 if not disclosed).
- Give guidance on every proposal on the ballot. "Against" must be justified by a policy rule. Write rationales
  in plain English a retail investor understands, in 1-3 sentences.
- Be fair and factual. You are assessing governance structures, not the company's products or its people's character.
`;

type Progress = (m: string) => Promise<void>;

async function callClaude(f: Filing, key: string, onProgress?: Progress, secondKey = "") {
  const isProxy = !f.source_type || f.source_type === "proxy";
  const sourceNote = f.source_type === "limited" ? `\nSource note: LIMITED REPORT. No governance filing exists; the text below is assembled from SEC data (${f.source_label}). Assess only what this text supports. Return proposals as an empty list, null outcomes, and do not raise flags without verbatim support. Key-person assessment may be low-confidence; state that in the summary.\n` : isProxy ? "" : `\nSource note: this is NOT a proxy statement (${f.source_label}). Apply the same policy to whatever governance disclosures it contains. There is no shareholder ballot in this document: return proposals as an empty list. Use null/empty outcomes where the document does not disclose them. Some pages were omitted as irrelevant; page numbers still follow the [[PAGE n]] markers.\n`;
  const sector = sectorForSic(f.sic ?? null);
  const sectorNote = `Sector: ${SECTOR_LABELS[sector]}${f.sic ? ` (SIC ${f.sic}${f.sic_description ? ` ${f.sic_description}` : ""})` : ""}.${sector === "financials" ? " For this financial company, ordinary-course loans to insiders on market terms (Regulation O lending on substantially the same terms as comparable transactions) are routine banking, not a related-party risk flag." : ""}\n`;
  const user = `Company: ${f.company} (${f.ticker})\nFiling: ${f.form} filed ${f.filing_date}\n${sectorNote}${sourceNote}\n<filing>\n${textWithPageMarkers(f)}\n</filing>\n\nProduce the governance assessment as JSON matching the schema.`;
  return highIntelligenceJson(SYSTEM, user, SCHEMA, key, secondKey, MODEL, onProgress);
}

export async function analyseMain(f: Filing, key: string, onProgress?: Progress, secondKey = "") {
  const t0 = Date.now();
  await onProgress?.(
    `Claude is reading ${f.pages.filter(Boolean).length} pages of the ${f.form} filed ${f.filing_date}...`,
  );
  const { result, model } = await callClaude(f, key, onProgress, secondKey);
  if (f.source_type && f.source_type !== "proxy") result.proposals = [];
  await onProgress?.("Verifying citations against the filing...");
  const pagesNorm = f.pages.map(normalizeQuote);
  result.outcomes = verifyOutcomes(outcomesSchema.parse(result.outcomes), f.pages);
  result.flags = result.flags.filter((flag: { category: string }) => flag.category !== OUTCOMES_CATEGORY);
  for (const fl of result.flags)
    [fl.verified, fl.page] = verifyQuote(fl.evidence_quote, fl.page, pagesNorm);
  result.flags.push(...outcomesFlags(result.outcomes));
  const kp = result.key_person;
  [kp.verified, kp.page] = verifyQuote(kp.evidence_quote, kp.page, pagesNorm);
  await onProgress?.("Scoring...");
  const sev: Record<string, number> = Object.fromEntries(SEVERITIES.map((s, i) => [s, i]));
  result.flags.sort(
    (a: { severity: string; category: string }, b: { severity: string; category: string }) =>
      (sev[a.severity] ?? 0) - (sev[b.severity] ?? 0) ||
      (a.category < b.category ? -1 : a.category > b.category ? 1 : 0),
  );
  result.score = score(result);
  result.meta = {
    company: f.company,
    ticker: f.ticker,
    form: f.form,
    filing_date: f.filing_date,
    url: f.url,
    pages: f.pages.length,
    model,
    scoring_version: SCORING_VERSION,
    source_type: f.source_type ?? "proxy",
    ...(f.source_label ? { source_label: f.source_label } : {}),
    ...(f.incorporation ? { incorporation: f.incorporation } : {}),
    ...(f.exchange ? { exchange: f.exchange } : {}),
    sector: sectorForSic(f.sic ?? null),
    sic: f.sic ?? null,
    ...(f.sic_description ? { sic_description: f.sic_description } : {}),
    seconds: Math.round((Date.now() - t0) / 1000),
    ...citationCounts(result),
  };
  result.policy = POLICY.map(([name, rule]) => ({ name, rule }));
  // Main reports are visible before facts arrive; missing areas must not inflate that early grade.
  result.score = evaluateReport(result as Report, DEFAULT_POLICY).score;
  return result as Report;
}

/** Verified-facts step, run after the main report has been saved and shown. */
export async function addFacts(f: Filing, secondKey: string, report: Report): Promise<Report> {
  const extracted = await extractPublicFacts(f, secondKey, report);
  const { facts_pending_at: _pending, ...rest } = report;
  const result = { ...rest, ...extracted } as Report;
  // The AI supplies narrative and qualitative judgements; code decides every structural finding and vote.
  result.score = evaluateReport(result, DEFAULT_POLICY).score;
  return result;
}

export async function analyse(f: Filing, key: string, onProgress?: Progress, secondKey = "") {
  const main = await analyseMain(f, key, onProgress, secondKey);
  await onProgress?.("Extracting verified facts for house policies...");
  return addFacts(f, secondKey, main);
}

function citationCounts(result: { flags: { evidence_quote: string; page: number; verified?: boolean }[]; key_person: { evidence_quote: string; page: number; verified?: boolean }; outcomes: import("../report-types").Outcomes }) {
  const quotes = [...result.flags, result.key_person, ...result.outcomes.activism];
  if (result.outcomes.tsr) quotes.push(result.outcomes.tsr);
  if (result.outcomes.say_on_pay) quotes.push(result.outcomes.say_on_pay);
  const unique = new Map(quotes.map((item) => [`${item.page}:${normalizeQuote(item.evidence_quote)}`, item]));
  return { citations_verified: [...unique.values()].filter((item) => item.verified).length, citations_total: unique.size };
}
