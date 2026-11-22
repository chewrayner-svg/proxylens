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
  ["Outcomes: say-on-pay support", "Use the last disclosed say-on-pay vote: support below 80% is medium; below 70% is high."],
];
export const policyText = () => POLICY.map(([n, r]) => `- ${n}: ${r}`).join("\n");
