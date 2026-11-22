// Ported verbatim from app/policy.py. Shown in the UI, so keep it in sync with the published policy.
export const POLICY: [string, string][] = [
  ["Board independence", "At least two-thirds of directors should be independent. Below one half is a high-severity flag."],
  ["Chair and CEO", "The roles of chair and CEO should be separate. If combined, there must be a lead independent director with real powers."],
  ["Director tenure", "Independent directors serving more than 12 years may no longer be independent in practice."],
  ["Overboarding", "Non-executive directors should hold no more than 4 public company boards in total; a sitting CEO no more than 2."],
  ["Attendance", "Directors attending fewer than 75% of meetings should be flagged and opposed."],
  ["Pay for performance", "CEO pay should be tied to stretching, disclosed performance targets. Mega-grants, retesting and discretionary awards are flagged."],
  ["Control and shareholder rights", "Flag dual-class or super-voting shares, staggered boards, supermajority requirements, poison pills and limits on shareholders calling meetings."],
  ["Related-party transactions", "Material transactions with directors, executives or their families must be disclosed and approved by independent directors."],
  ["Auditor", "Flag auditor tenure above 20 years and non-audit fees above 50% of audit fees."],
  ["Key-person risk", "Flag heavy reliance on one individual (founder or CEO) without a disclosed, credible succession plan or a strong second line of leadership."],
  ["Responsiveness", "If a proposal received more than 20% opposition last year, the board should disclose what it did in response."],
  ["Outcomes: cumulative TSR", "Use company and peer-group cumulative TSR per $100 over the longest period in the Pay versus Performance table: a peer-minus-company lag above 25 points is high, 0–25 points is medium, and outperformance is a strength."],
  ["Outcomes: activist involvement", "An activist campaign, settlement or cooperation agreement disclosed in the proxy is a medium finding; repeated mentions count once."],
  ["Risk oversight (financials)", "Banks, insurers and other financial companies should have a dedicated board risk committee with an independent chair, Chief Risk Officer access to the board, and incentives adjusted for risk. Current regulatory enforcement actions are high severity."],
  ["Safety & operations (industrial)", "Industrial and manufacturing companies should have a board committee overseeing safety and operations and include safety or quality in incentive pay. Major safety or environmental events in the last 3 years are high severity."],
  ["Outcomes: say-on-pay support", "Use the last disclosed say-on-pay vote: support below 80% is medium; below 70% is high."],
];
export const policyText = () => POLICY.map(([n, r]) => `- ${n}: ${r}`).join("\n");
export const SECTOR_POLICY_NAMES = ["Risk oversight (financials)", "Safety & operations (industrial)"];
// Maps each plain-English policy card to the house-policy rule ids it switches on/off.
export const POLICY_RULE_IDS: Record<string, string[]> = {
  "Board independence": ["independence"],
  "Chair and CEO": ["chair"],
  "Director tenure": ["tenure"],
  "Overboarding": ["overboarding"],
  "Attendance": ["attendance"],
  "Pay for performance": ["pay_design"],
  "Control and shareholder rights": ["founder_control", "dual_class", "staggered", "supermajority", "poison_pill", "special_meeting", "written_consent"],
  "Related-party transactions": ["related_party"],
  "Auditor": ["auditor_tenure", "non_audit_fees"],
  "Key-person risk": ["key_person", "succession"],
  "Responsiveness": ["responsiveness"],
  "Outcomes: cumulative TSR": ["tsr"],
  "Outcomes: activist involvement": ["activist"],
  "Outcomes: say-on-pay support": ["say_on_pay"],
  "Risk oversight (financials)": ["risk_committee", "risk_chair_independent", "risk_expert", "cro_access", "risk_adjusted_pay", "regulatory_enforcement"],
  "Safety & operations (industrial)": ["safety_committee", "safety_in_pay", "safety_event"],
};
