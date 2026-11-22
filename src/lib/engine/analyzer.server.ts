// Port of app/analyzer.py: Claude call (streamed), citation verification and scoring.
import { POLICY, policyText } from "./policy";
import { CATEGORIES, SEVERITIES, score, norm, verifyQuote } from "./scoring";
import { textWithPageMarkers, type Filing } from "./edgar.server";

export const MODEL = "claude-opus-5-5";
const _str = { type: "string" }, _int = { type: "integer" }, _bool = { type: "boolean" };
const obj = (props: Record<string, unknown>) => ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });

export const SCHEMA = obj({
  company_summary: _str,
  board: obj({
    ceo_is_chair: _bool, has_lead_independent_director: _bool,
    directors: { type: "array", items: obj({ name: _str, role: _str, independent: _bool, tenure_years: _int, other_public_boards: _int, note: _str }) },
  }),
  pay: obj({ ceo_name: _str, ceo_total_pay_usd: _int, summary: _str }),
  key_person: obj({ person: _str, dependency_level: { type: "string", enum: ["high", "medium", "low"] }, succession_plan_disclosed: _bool, summary: _str, evidence_quote: _str, page: _int }),
  flags: { type: "array", items: obj({ category: { type: "string", enum: [...CATEGORIES] }, severity: { type: "string", enum: [...SEVERITIES] }, title: _str, explanation: _str, policy_rule: _str, evidence_quote: _str, page: _int }) },
  proposals: { type: "array", items: obj({ number: _str, title: _str, board_recommendation: _str, guidance: { type: "string", enum: ["For", "Against", "Case by case"] }, rationale: _str, page: _int }) },
});

export const SYSTEM = `You are ProxyLens, an independent corporate governance analyst. You read a company's proxy statement
and produce an evidence-based governance assessment for ordinary shareholders who are voting their own shares.

Apply this published voting policy consistently:
${policyText()}

Rules:
- Every flag and the key-person assessment must be backed by a short VERBATIM quote (10-40 words) copied exactly
  from the filing text, plus the page number from the nearest preceding [[PAGE n]] marker. Copy the quote character
  for character; do not paraphrase, merge sentences or fix typos. If you cannot find supporting text, do not raise the flag.
- Include positive findings (severity "positive") where the company does well, so the assessment is balanced.
- Raise 8-16 flags in total, prioritising what matters most to a shareholder deciding how to vote.
- Name the specific policy rule each flag relates to in policy_rule.
- List every director nominee. Use 0 for unknown integers; never guess numbers that are not disclosed.
- For ceo_total_pay_usd use the Summary Compensation Table total for the most recent year (0 if not disclosed).
- Give guidance on every proposal on the ballot. "Against" must be justified by a policy rule. Write rationales
  in plain English a retail investor understands, in 1-3 sentences.
- Be fair and factual. You are assessing governance structures, not the company's products or its people's character.
`;

type Progress = (m: string) => Promise<void>;

async function stream(body: Record<string, unknown>, key: string, withFallback: boolean, onProgress?: Progress) {
  const h: Record<string, string> = { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" };
  const b = { ...body, stream: true } as Record<string, unknown>;
  if (withFallback) { h["anthropic-beta"] = "server-side-fallback-2026-07-01"; b["fallbacks"] = "default"; }
  const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: h, body: JSON.stringify(b) });
  if (!res.ok) {
    const t = await res.text();
    const err = new Error(`Anthropic API error ${res.status}: ${t.slice(0, 300)}`) as Error & { status?: number; body?: string };
    err.status = res.status; err.body = t;
    throw err;
  }
  if (!res.body) throw new Error("Anthropic returned an empty response.");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "", stop: string | null = null, lastReport = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
      if (!data) continue;
      const ev = JSON.parse(data);
      if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
        text += ev.delta.text;
        if (onProgress && text.length - lastReport >= 2000) { lastReport = text.length; await onProgress(`Writing assessment (${Math.floor(text.length / 1000)}k characters)...`); }
      } else if (ev.type === "message_delta" && ev.delta?.stop_reason) stop = ev.delta.stop_reason;
      else if (ev.type === "error") throw new Error(`Anthropic stream error: ${ev.error?.message ?? "unknown"}`);
    }
  }
  return { text, stop };
}

async function callClaude(f: Filing, key: string, onProgress?: Progress) {
  const user = `Company: ${f.company} (${f.ticker})\nFiling: ${f.form} filed ${f.filing_date}\n\n<filing>\n${textWithPageMarkers(f)}\n</filing>\n\nProduce the governance assessment as JSON matching the schema.`;
  const body = {
    model: MODEL, max_tokens: 64000, system: SYSTEM,
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: user }],
  };
  let msg;
  try { msg = await stream(body, key, true, onProgress); }
  catch (e) {
    const err = e as { status?: number; body?: string };
    if (err.status !== 400 || !(err.body ?? "").toLowerCase().includes("fallback")) throw e;
    msg = await stream(body, key, false, onProgress);
  }
  if (msg.stop === "refusal") throw new Error("The model declined to analyse this filing.");
  if (msg.stop === "max_tokens") throw new Error("The analysis was cut off (max_tokens). Try again.");
  return JSON.parse(msg.text);
}

export async function analyse(f: Filing, key: string, onProgress?: Progress) {
  const t0 = Date.now();
  await onProgress?.(`Claude is reading ${f.pages.length} pages of the ${f.filing_date} proxy statement...`);
  const result = await callClaude(f, key, onProgress);
  await onProgress?.("Verifying citations against the filing...");
  const pagesNorm = f.pages.map(norm);
  for (const fl of result.flags) [fl.verified, fl.page] = verifyQuote(fl.evidence_quote, fl.page, pagesNorm);
  const kp = result.key_person;
  [kp.verified, kp.page] = verifyQuote(kp.evidence_quote, kp.page, pagesNorm);
  await onProgress?.("Scoring...");
  const sev: Record<string, number> = Object.fromEntries(SEVERITIES.map((s, i) => [s, i]));
  result.flags.sort((a: { severity: string; category: string }, b: { severity: string; category: string }) =>
    sev[a.severity]! - sev[b.severity]! || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  result.score = score(result);
  result.meta = {
    company: f.company, ticker: f.ticker, form: f.form, filing_date: f.filing_date, url: f.url, pages: f.pages.length,
    model: MODEL, seconds: Math.round((Date.now() - t0) / 1000),
    citations_verified: result.flags.filter((x: { verified: boolean }) => x.verified).length, citations_total: result.flags.length,
  };
  result.policy = POLICY.map(([name, rule]) => ({ name, rule }));
  return result;
}
