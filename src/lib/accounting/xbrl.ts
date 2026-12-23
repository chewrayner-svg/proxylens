/** Pure point-in-time selection. No models, estimation, or governance scoring. */
export type XbrlValue = {
  start?: string; end: string; val: number; accn: string; fy: number;
  fp: string; form: string; filed: string;
};
export type CompanyFacts = {
  cik: number; entityName: string;
  facts: Record<string, Record<string, { units: Record<string, XbrlValue[]> }>>;
};
export const METRICS = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
  receivables: ['AccountsReceivableNetCurrent'],
  netIncome: ['NetIncomeLoss'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities'],
  deferredRevenue: ['ContractWithCustomerLiabilityCurrent', 'ContractWithCustomerLiabilityNoncurrent', 'DeferredRevenueCurrent', 'DeferredRevenueNoncurrent'],
  costOfRevenue: ['CostOfRevenue', 'CostOfGoodsAndServicesSold'],
  inventory: ['InventoryNet'],
  totalAssets: ['Assets'],
  currentAssets: ['AssetsCurrent'],
  currentLiabilities: ['LiabilitiesCurrent'],
  ppe: ['PropertyPlantAndEquipmentNet'],
  depreciation: ['DepreciationDepletionAndAmortization', 'Depreciation'],
  sga: ['SellingGeneralAndAdministrativeExpense'],
  longTermDebt: ['LongTermDebtNoncurrent', 'LongTermDebt'],
  securities: ['AvailableForSaleSecuritiesDebtSecuritiesNoncurrent', 'LongTermInvestments'],
} as const;
export type MetricName = keyof typeof METRICS;
const FLOW = new Set<MetricName>(['revenue', 'netIncome', 'cfo', 'costOfRevenue', 'depreciation', 'sga']);
export type EvidenceValue = {
  value: number; tag: string; accession: string; filed: string;
  periodEnd: string; fiscalYear: number; form: string;
};
export type AnnualMetric = EvidenceValue & { note?: 'current only'; components?: EvidenceValue[] };
export type AnnualFacts = {
  cik: string; company: string; sic: number | null;
  years: { fy: number; periodEnd: string; metrics: Record<MetricName, AnnualMetric | null>;
    missingReasons: Partial<Record<MetricName, 'Insufficient data'>> }[];
};
export type AnnualOptions = { asOfDate?: string; years?: number };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(value: string): boolean {
  return DATE.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
/** 52/53-week years can end in the first days of January; they belong to the year just finished. */
function fiscalYear(end: string): number {
  return new Date(Date.parse(end) - 7 * 86400000).getUTCFullYear();
}
function annual(row: XbrlValue, flow: boolean, asOf: string): boolean {
  if (!isIsoDate(row.end) || !isIsoDate(row.filed) || row.filed > asOf || row.end > row.filed ||
      row.fp !== 'FY' || !['10-K', '10-K/A'].includes(row.form) || !Number.isFinite(row.val)) return false;
  if (!flow) return !row.start;
  if (!row.start || !isIsoDate(row.start)) return false;
  const days = (Date.parse(row.end) - Date.parse(row.start)) / 86400000;
  return days >= 350 && days <= 380;
}
function values(facts: CompanyFacts, tag: string): XbrlValue[] {
  return facts.facts['us-gaap']?.[tag]?.units['USD'] ?? [];
}
function select(facts: CompanyFacts, tag: string, end: string, flow: boolean, asOf: string): EvidenceValue | null {
  const eligible = values(facts, tag).filter(row => row.end === end && annual(row, flow, asOf));
  const originalForms = eligible.filter(row => row.form === '10-K');
  const row = (originalForms.length ? originalForms : eligible)
    .sort((a, b) => a.filed.localeCompare(b.filed) || a.accn.localeCompare(b.accn))[0];
  if (!row) return null;
  return { value: row.val, tag, accession: row.accn, filed: row.filed, periodEnd: end,
    fiscalYear: fiscalYear(end), form: row.form };
}
function deferred(facts: CompanyFacts, end: string, asOf: string): AnnualMetric | null {
  for (const [current, noncurrent] of [
    ['ContractWithCustomerLiabilityCurrent', 'ContractWithCustomerLiabilityNoncurrent'],
    ['DeferredRevenueCurrent', 'DeferredRevenueNoncurrent'],
  ] as const) {
    const a = select(facts, current, end, false, asOf);
    if (!a) continue;
    const b = select(facts, noncurrent, end, false, asOf);
    if (!b) return { ...a, note: 'current only' };
    return { ...a, value: a.value + b.value, tag: `${a.tag} + ${b.tag}`,
      filed: a.filed > b.filed ? a.filed : b.filed, components: [a, b] };
  }
  return null;
}
export function selectAnnualFacts(facts: CompanyFacts, sic: number | null, options: AnnualOptions = {}): AnnualFacts {
  const asOf = options.asOfDate ?? '9999-12-31';
  if (!isIsoDate(asOf)) throw new Error('Use a valid YYYY-MM-DD as-of date.');
  const count = options.years ?? 5;
  if (!Number.isInteger(count) || count < 1 || count > 30) throw new Error('Years must be between 1 and 30.');
  // Annual flow intervals identify fiscal year ends, not the filing's fy label on prior-year comparatives.
  const ends = [...new Set([...FLOW].flatMap(name => METRICS[name].flatMap(tag =>
    values(facts, tag).filter(row => annual(row, true, asOf)).map(row => row.end))))]
    .sort().reverse();
  const seen = new Set<number>();
  const selectedEnds = ends.filter(end => { const fy = fiscalYear(end); if (seen.has(fy)) return false; seen.add(fy); return true; }).slice(0, count);
  return { cik: String(facts.cik).padStart(10, '0'), company: facts.entityName, sic,
    years: selectedEnds.map(periodEnd => {
      const metrics = {} as Record<MetricName, AnnualMetric | null>;
      const missingReasons: Partial<Record<MetricName, 'Insufficient data'>> = {};
      for (const name of Object.keys(METRICS) as MetricName[]) {
        metrics[name] = name === 'deferredRevenue' ? deferred(facts, periodEnd, asOf) :
          METRICS[name].map(tag => select(facts, tag, periodEnd, FLOW.has(name), asOf)).find(Boolean) ?? null;
        if (!metrics[name]) missingReasons[name] = 'Insufficient data';
      }
      return { fy: fiscalYear(periodEnd), periodEnd, metrics, missingReasons };
    }) };
}