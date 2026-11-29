import { z } from "zod";
import type { Flag, Outcomes, OutcomeEvidence } from "../report-types";
import { normalizeQuote, OUTCOMES_CATEGORY, verifyQuote } from "./scoring";

const evidence = { evidence_quote: z.string().min(1), page: z.number().int().min(1) };
export const outcomesSchema = z.object({
  tsr: z.object({ ...evidence, company_tsr: z.number().nonnegative(), peer_group_tsr: z.number().nonnegative(), period_years: z.number().int().positive(), end_year: z.number().int().min(1900), peer_group: z.string().min(1) }).nullable(),
  activism: z.array(z.object({ ...evidence, description: z.string().min(1) })),
  say_on_pay: z.object({ ...evidence, support_pct: z.number().min(0).max(100), year: z.number().int().min(1900) }).nullable(),
});

/** Check numeric table cells too: a valid narrative quote alone cannot substantiate invented TSR. */
export function numberInText(value: number, text: string) {
  const tokens = normalizeQuote(text).replace(/,/g, "").match(/\d+(?:\.\d+)?/g) ?? [];
  return tokens.some((token) => Number(token) === value);
}

export function verifyOutcomes(outcomes: Outcomes, pages: string[]): Outcomes {
  const normalized = pages.map(normalizeQuote);
  const verify = (item: OutcomeEvidence, numbers: number[] = []) => {
    [item.verified, item.page] = verifyQuote(item.evidence_quote, item.page, normalized);
    const text = pages[item.page - 1] ?? "";
    item.verified = item.verified && numbers.every((value) => numberInText(value, text));
  };
  if (outcomes.tsr) verify(outcomes.tsr, [outcomes.tsr.company_tsr, outcomes.tsr.peer_group_tsr, outcomes.tsr.end_year]);
  if (outcomes.say_on_pay) verify(outcomes.say_on_pay, [outcomes.say_on_pay.support_pct]);
  for (const item of outcomes.activism) verify(item);
  // A beneficial-ownership entry alone is not evidence of a campaign or agreement.
  outcomes.activism = outcomes.activism.filter((item) => /activis[mt]|campaign|settlement|cooperation|co-operation|proxy contest|proxy fight|nomination|nominated|nominating|board representation|board changes|join (?:our |the )?board|standstill|agreement with/i.test(item.evidence_quote));
  return outcomes;
}

export function outcomesFlags(outcomes: Outcomes): Flag[] {
  const flags: Flag[] = [];
  const add = (item: OutcomeEvidence, severity: Flag["severity"], title: string, explanation: string, policy_rule: string) => {
    if (!item.verified) return;
    flags.push({ category: OUTCOMES_CATEGORY, severity, title, explanation, policy_rule, evidence_quote: item.evidence_quote, page: item.page, verified: true });
  };
  const tsr = outcomes.tsr;
  if (tsr) {
    const lag = tsr.peer_group_tsr - tsr.company_tsr;
    add(tsr, lag > 25 ? "high" : lag >= 0 ? "medium" : "positive", lag >= 0 ? "TSR trails peer group" : "TSR exceeds peer group", `Over ${tsr.period_years} years ending ${tsr.end_year}, $100 returned $${tsr.company_tsr} at the company versus $${tsr.peer_group_tsr} for ${tsr.peer_group}.`, "Outcomes: cumulative TSR");
  }
  // One disclosed campaign/settlement risk per company, not one penalty per mention.
  const activism = outcomes.activism.find((item) => item.verified);
  if (activism) add(activism, "medium", "Disclosed activist involvement", activism.description, "Outcomes: activist involvement");
  const pay = outcomes.say_on_pay;
  if (pay && pay.support_pct < 80) add(pay, pay.support_pct < 70 ? "high" : "medium", "Say-on-pay opposition", `Last disclosed say-on-pay support was ${pay.support_pct}% in ${pay.year}.`, "Outcomes: say-on-pay support");
  return flags;
}