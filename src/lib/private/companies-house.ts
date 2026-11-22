import type { CHData, CHItem } from "./companies-house.server";
import type { PrivateFlag, PrivatePerson } from "./types";
import { UK_WEIGHTS } from "./types";
import { privateScore } from "./scoring";
import { pscKind, controlBand, controllingCorporatePsc, corporateParentNumber, controlChangeType } from "./ownership";
const director = (p: CHItem) =>
  ["director", "corporate-director", "nominee-director"].includes(p.officer_role ?? "");
const sameName = (a: string, b: string) =>
  a
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(/\s+/)
    .filter((word) => word && !["mr", "mrs", "ms", "miss", "dr", "sir", "dame"].includes(word))
    .sort()
    .join(" ") ===
  b
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(/\s+/)
    .filter((word) => word && !["mr", "mrs", "ms", "miss", "dr", "sir", "dame"].includes(word))
    .sort()
    .join(" ");
export function companyChecks(data: CHData, now = Date.now()) {
  const { profile: p, officers, pscs, filings, charges, appointments } = data;
  const root = `https://find-and-update.company-information.service.gov.uk/company/${p.company_number}`;
  const flags: PrivateFlag[] = [];
  const add = (
    category: string,
    severity: PrivateFlag["severity"],
    title: string,
    explanation: string,
    path: string,
  ) =>
    flags.push({
      category,
      severity,
      title,
      explanation,
      policy_rule: title,
      evidence_quote: explanation,
      page: 1,
      verified: true,
      evidence_url: path.startsWith("https://") ? path : root + path,
    });
  if (p.company_status !== "active")
    add(
      "Filing discipline",
      "high",
      "Company is not active",
      `Registered status: ${p.company_status}.`,
      "",
    );
  const accounts = p.accounts?.next_accounts;
  const confirmation = p.confirmation_statement;
  if (accounts?.overdue)
    add(
      "Filing discipline",
      "high",
      "Accounts overdue",
      `Next accounts due: ${accounts.due_on ?? "not stated"}; the register marks them overdue.`,
      "/filing-history",
    );
  if (confirmation?.overdue)
    add(
      "Filing discipline",
      "medium",
      "Confirmation statement overdue",
      `Next confirmation statement due: ${confirmation.next_due ?? "not stated"}; the register marks it overdue.`,
      "/filing-history",
    );
  if (accounts && confirmation && !accounts.overdue && !confirmation.overdue)
    add(
      "Filing discipline",
      "positive",
      "Filings up to date",
      "The register does not mark the next accounts or confirmation statement overdue.",
      "/filing-history",
    );
  const late = filings.filter((f) => /late|overdue/.test((f.description ?? "").toLowerCase()));
  if (late.length)
    add(
      "Filing discipline",
      "low",
      "Late-filing references",
      `${late.length} recent filing descriptions refer to lateness or overdue filings; check the individual entries.`,
      "/filing-history",
    );
  const active = officers.filter((o) => director(o) && !o.resigned_on);
  const activePsc = pscs.filter((o) => !o.ceased_on);
  if (active.length === 1)
    add(
      "Key person",
      "high",
      "One active director",
      `${active[0]?.name ?? "The company"} is the only active director.`,
      "/officers",
    );
  const majority = (c: CHItem) =>
    c.natures_of_control?.some((n) =>
      /ownership-of-shares-(50-to-75|75-to-100)-percent|voting-rights-(50-to-75|75-to-100)-percent/.test(
        n,
      ),
    );
  const sole = active[0];
  if (
    active.length === 1 &&
    sole &&
    activePsc.some((c) => pscKind(c) === "individual" && majority(c) && sameName(c.name ?? "", sole.name ?? ""))
  )
    add(
      "Key person",
      "high",
      "Sole director is majority controller",
      "The sole active director is also recorded as a person with more than 50% of shares or voting rights.",
      "/persons-with-significant-control",
    );
  if (active.length > 1)
    add(
      "Key person",
      "positive",
      "Multiple active directors",
      `${active.length} directors are currently active.`,
      "/officers",
    );
  const ownership = data.ownership ?? [{ profile: p, pscs }];
  const ownership_chain: { name: string; company_number?: string; kind?: string; evidence_url?: string; control?: string[] }[] = [];
  for (const level of ownership) {
    ownership_chain.push({ name: level.profile.company_name, company_number: level.profile.company_number });
    const parent = controllingCorporatePsc(level.pscs);
    const parentNumber = parent ? corporateParentNumber(parent) : undefined;
    const evidence = `https://find-and-update.company-information.service.gov.uk/company/${level.profile.company_number}/persons-with-significant-control`;
    if (parent) {
      add("Control", "low", "Part of a group",
        `Owned by ${parent.name ?? "a corporate entity"}${parentNumber ? ` (${parentNumber})` : ""}. Control sits with the parent company; see the parent's report. Evidence: ${level.profile.company_name} (${level.profile.company_number}).`, evidence);
      const groupFlag = flags[flags.length - 1];
      if (groupFlag && parentNumber) groupFlag.parent_company_number = parentNumber;
    }
    const undisclosed = level.pscs.filter(c => !c.ceased_on &&
      (["super-secure", "exempt"].includes(pscKind(c)) || /not-identified|not-confirmed|steps-to-find|restrictions-notice/.test(c.statement ?? "")));
    if (undisclosed.length) add("Control", "medium", "Ownership not fully disclosed",
      `${level.profile.company_name} (${level.profile.company_number}) has protected, exempt or unresolved PSC entries. The public register does not fully disclose ownership; this does not imply wrongdoing.`, evidence);
  }
  const top = ownership[ownership.length - 1];
  if (top) {
    const topPscs = top.pscs.filter(c => !c.ceased_on && !c.statement);
    for (const c of topPscs) {
      const number = corporateParentNumber(c);
      ownership_chain.push({ name: c.name ?? (pscKind(c) === "super-secure" ? "Protected controller" : "Unnamed controller"), kind: pscKind(c), control: c.natures_of_control ?? [], evidence_url: `https://find-and-update.company-information.service.gov.uk/company/${top.profile.company_number}/persons-with-significant-control`, ...(number ? { company_number: number } : {}) });
    }
    const individuals = topPscs.filter(c => pscKind(c) === "individual" && controlBand(c) > 0);
    const single = individuals[0];
    if (!controllingCorporatePsc(top.pscs) && individuals.length === 1 && single) {
      const band = controlBand(single);
      add("Control", band === 75 ? "high" : "medium", "Concentrated control",
        `${single.name ?? "One individual"} has a registered ${band === 75 ? "75–100%" : "50–75%"} shareholding or voting-rights band at ${top.profile.company_name} (${top.profile.company_number}). Evidence comes from this company's PSC register; this is not a calculated indirect shareholding in the subsidiary.`,
        `https://find-and-update.company-information.service.gov.uk/company/${top.profile.company_number}/persons-with-significant-control`);
    }
  }
  const since3 = new Date(now);
  since3.setUTCFullYear(since3.getUTCFullYear() - 3);
  const since5 = new Date(now);
  since5.setUTCFullYear(since5.getUTCFullYear() - 5);
  const recent = (date?: string) =>
    date ? Date.parse(date) >= since3.getTime() && Date.parse(date) <= now : false;
  const changes = filings.filter((f) => controlChangeType(f.type ?? "") && recent(f.date));
  if (changes.length)
    add(
      "Control",
      "medium",
      "Recent control changes",
      `${changes.filter(f => controlChangeType(f.type ?? "") === "notification").length} new-PSC notifications (PSC01–PSC03) and ${changes.filter(f => controlChangeType(f.type ?? "") === "cessation").length} PSC cessations (PSC07–PSC09) filed in the last three years. Routine changes of details (PSC04–PSC06) are excluded; these filings record changes to registered controllers, not necessarily a transfer of shares.`,
      "/filing-history",
    );
  const allDirs = officers.filter(director);
  const turnover = allDirs.reduce(
    (n, o) => n + Number(recent(o.appointed_on)) + Number(recent(o.resigned_on)),
    0,
  );
  if (turnover)
    add(
      "Board",
      turnover / Math.max(active.length, 1) >= 1 ? "medium" : "low",
      "Director turnover",
      `${turnover} appointments or resignations in three years relative to ${active.length} active directors (${(turnover / Math.max(active.length, 1)).toFixed(2)} events per active director).`,
      "/officers",
    );
  if (
    active.length &&
    active.every((o) => o.appointed_on && Date.parse(o.appointed_on) < since5.getTime())
  )
    add(
      "Board",
      "low",
      "No new active directors in five years",
      "Every current director was appointed more than five years ago.",
      "/officers",
    );
  const outstanding = charges.filter((c) => c.status === "outstanding");
  if (outstanding.length)
    add(
      "Financial",
      "medium",
      "Outstanding secured charges",
      `${outstanding.length} outstanding charges. Lenders: ${[...new Set(outstanding.flatMap((c) => c.persons_entitled?.map((x) => x.name ?? "Not named") ?? []))].join("; ") || "not stated"}. Secured lending does not itself imply financial distress.`,
      "/charges",
    );
  else
    add(
      "Financial",
      "positive",
      "No outstanding charges",
      "No outstanding charges are returned by the register.",
      "/charges",
    );
  const people: PrivatePerson[] = active.map((o) => {
    const ap = appointments.find((a) => a.name === o.name)?.items ?? [];
    const countCompanies = (items: CHItem[]) =>
      new Set(
        items.map(
          (a, index) =>
            a.appointed_to?.company_number ?? a.appointed_to?.company_name ?? `unknown-${index}`,
        ),
      ).size;
    const status = (s: string) =>
      countCompanies(ap.filter((a) => a.appointed_to?.company_status === s));
    const living = ap.filter(
      (a) =>
        !a.resigned_on &&
        a.appointed_to?.company_status === "active" &&
        a.appointed_to.company_number !== p.company_number,
    ).length;
    const dissolved = status("dissolved"),
      liquidation = status("liquidation"),
      administration = countCompanies(
        ap.filter((a) => /administration/.test(a.appointed_to?.company_status ?? "")),
      );
    const checked = appointments.some((a) => a.name === o.name);
    if (dissolved + liquidation + administration)
      add(
        "Track record",
        "low",
        `${o.name}: company links`,
        `${o.name} is linked to ${dissolved} companies that were later dissolved, ${liquidation} in liquidation, and ${administration} in administration. These links do not imply wrongdoing.`,
        "/officers",
      );
    if (living >= 5)
      add(
        "Track record",
        "medium",
        `${o.name}: multiple appointments`,
        `${living} other active appointments at active companies, excluding this company.`,
        "/officers",
      );
    return {
      name: o.name ?? "Unnamed director",
      role: o.officer_role ?? "director",
      appointed: o.appointed_on ?? "Not stated",
      ...(checked ? { active_appointments: living, dissolved, liquidation, administration } : {}),
    };
  });
  for (const c of activePsc)
    people.push({
      name: c.name ?? "Unnamed controller",
      role: `PSC — ${pscKind(c)}`,
      appointed: c.date ?? "Not stated",
      control: c.natures_of_control ?? [],
    });
  return { flags, people, ownership_chain, score: privateScore(flags, UK_WEIGHTS) };
}
