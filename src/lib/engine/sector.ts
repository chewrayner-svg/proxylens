import { CATEGORIES, SECTOR_WEIGHTS, percentileRank } from "./scoring";

export type Sector = "financials" | "industrial" | "tech" | "default";
export const SECTORS: Sector[] = ["default", "tech", "financials", "industrial"];
export const SECTOR_LABELS: Record<Sector, string> = { financials: "Financials", industrial: "Industrial & manufacturing", tech: "Technology", default: "General" };
export const SIC_MAPPING: Record<Exclude<Sector, "default">, string> = {
  financials: "6000–6499, 6700–6797, 6799 (banks, lenders, brokers, asset managers, insurers, holding and investment offices). REITs (6798) use General.",
  tech: "3570–3579, 3660–3699 (including semiconductors 3674), 7370–7379",
  industrial: "1000–1799, 2000–3999 (excluding the technology ranges), 4000–4799, 4900–4999",
};

const within = (n: number, a: number, b: number) => n >= a && n <= b;
export function sectorForSic(sic: number | null): Sector {
  if (sic === null || !Number.isFinite(sic)) return "default";
  if (within(sic, 6000, 6499) || within(sic, 6700, 6797) || sic === 6799) return "financials";
  if (within(sic, 3570, 3579) || within(sic, 3660, 3699) || within(sic, 7370, 7379)) return "tech";
  if (within(sic, 1000, 1799) || within(sic, 2000, 3999) || within(sic, 4000, 4799) || within(sic, 4900, 4999)) return "industrial";
  return "default";
}
export function parseSic(sic: unknown): number | null {
  const n = typeof sic === "number" ? sic : typeof sic === "string" && sic.trim() ? Number(sic) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}
export const asSector = (s: unknown): Sector => (SECTORS.includes(s as Sector) ? (s as Sector) : "default");

/** policy weights + (sector profile − default profile), clamped at 0 and renormalised to exactly 100 (one decimal). */
export function effectiveWeights(base: Record<string, number>, sector: Sector): Record<string, number> {
  const raw: Record<string, number> = {};
  for (const c of CATEGORIES) raw[c] = Math.max(0, (base[c] ?? 0) + (SECTOR_WEIGHTS[sector][c] ?? 0) - (SECTOR_WEIGHTS.default[c] ?? 0));
  const total = Object.values(raw).reduce((a, b) => a + b, 0);
  if (total <= 0) return { ...SECTOR_WEIGHTS[sector] };
  const out: Record<string, number> = {};
  for (const c of CATEGORIES) out[c] = Math.round((raw[c] ?? 0) * 1000 / total) / 10;
  const drift = Math.round((100 - Object.values(out).reduce((a, b) => a + b, 0)) * 10) / 10;
  if (drift) {
    const largest = CATEGORIES.reduce((m, c) => ((out[c] ?? 0) > (out[m] ?? 0) ? c : m), CATEGORIES[0]);
    out[largest] = Math.round(((out[largest] ?? 0) + drift) * 10) / 10;
  }
  return out;
}

/** Ranks within the sector when at least 5 analysed companies share it, otherwise across everyone. */
export function sectorPercentile(target: { overall: number; sector: Sector }, cohort: { overall: number; sector: Sector }[]) {
  const peers = cohort.filter((c) => c.sector === target.sector);
  if (peers.length >= 5) return { rank: percentileRank(target.overall, peers.map((p) => p.overall)), label: `within ${SECTOR_LABELS[target.sector]} (${peers.length} companies)` };
  return { rank: percentileRank(target.overall, cohort.map((p) => p.overall)), label: `across all analysed companies${cohort.length ? ` (${cohort.length})` : ""} (fewer than 5 in sector)` };
}
