import type { CHItem } from "./companies-house.server";

export type PscKind = "individual" | "corporate entity" | "legal person" | "super-secure" | "exempt" | "unknown";
export function pscKind(psc: CHItem): PscKind {
  const kind = psc.kind ?? "";
  if (/super-secure/.test(kind)) return "super-secure";
  if (/exempt/.test(psc.statement ?? "") || /exempt/.test(kind)) return "exempt";
  if (kind === "corporate-entity-person-with-significant-control") return "corporate entity";
  if (kind === "legal-person-person-with-significant-control") return "legal person";
  if (kind === "individual-person-with-significant-control") return "individual";
  return "unknown";
}
export function controlBand(psc: CHItem): 75 | 50 | 0 {
  if (psc.natures_of_control?.some(n => /^(ownership-of-shares|voting-rights)-75-to-100-percent$/.test(n))) return 75;
  if (psc.natures_of_control?.some(n => /^(ownership-of-shares|voting-rights)-50-to-75-percent$/.test(n))) return 50;
  return 0;
}
export function controllingCorporatePsc(pscs: CHItem[]) {
  const dominant = pscs.filter(p => !p.ceased_on && controlBand(p) === 75);
  const only = dominant[0];
  return dominant.length === 1 && only && pscKind(only) === "corporate entity" ? only : undefined;
}
export function corporateParentNumber(psc: CHItem): string | undefined {
  if (pscKind(psc) !== "corporate entity") return undefined;
  const identification = psc.identification;
  const jurisdiction = `${identification?.country_registered ?? ""} ${identification?.place_registered ?? ""} ${identification?.legal_authority ?? ""}`;
  if (!/united kingdom|great britain|england|wales|scotland|northern ireland|companies act/i.test(jurisdiction)) return undefined;
  const number = identification?.registration_number?.replace(/\s/g, "").toUpperCase();
  if (!number || !/^(\d{1,8}|[A-Z]{2}\d{6})$/.test(number)) return undefined;
  return number.padStart(8, "0");
}
// PSC01–03 notify new individual/corporate/legal PSCs; PSC07–09 record cessations.
// PSC04–06 change details, so they are deliberately excluded.
export function controlChangeType(type: string): "notification" | "cessation" | undefined {
  if (/^PSC0[123]$/.test(type.toUpperCase())) return "notification";
  if (/^PSC0[789]$/.test(type.toUpperCase())) return "cessation";
  return undefined;
}