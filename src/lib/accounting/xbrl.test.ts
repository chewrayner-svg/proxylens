import { describe, expect, it } from 'vitest';
import { selectAnnualFacts } from './xbrl';
import type { CompanyFacts, XbrlValue } from './xbrl';

const row = (patch: Partial<XbrlValue> = {}): XbrlValue => ({
  start: '2022-01-01', end: '2022-12-31', val: 100, accn: '000001-23-000001',
  fy: 2022, fp: 'FY', form: '10-K', filed: '2023-02-01', ...patch,
});
const instant = (patch: Partial<XbrlValue> = {}): XbrlValue => {
  const { start, ...base } = row(patch);
  return base;
};
function facts(tags: Record<string, XbrlValue[]>, otherUnits: Record<string, XbrlValue[]> = {}): CompanyFacts {
  return { cik: 123, entityName: 'Test Co', facts: { 'us-gaap': Object.fromEntries(Object.entries(tags).map(([tag, rows]) => [tag, { units: { USD: rows, ...otherUnits } }])) } };
}
const revenue = { Revenues: [row()] };
describe('annual point-in-time XBRL', () => {
  it('keeps the earliest filed value, not the restated comparative or latest value', () => {
    const result = selectAnnualFacts(facts({ Revenues: [row({ val: 999, fy: 2024, filed: '2025-02-01' }), row({ val: 100 })] }), 3571);
    expect(result.years[0]?.metrics.revenue).toMatchObject({ value: 100, filed: '2023-02-01', fiscalYear: 2022, accession: '000001-23-000001', form: '10-K' });
    expect(result.cik).toBe('0000000123');
  });
  it('hides values filed after asOfDate', () => {
    expect(selectAnnualFacts(facts(revenue), null, { asOfDate: '2023-01-31' }).years).toHaveLength(0);
    expect(selectAnnualFacts(facts(revenue), null, { asOfDate: '2023-02-01' }).years[0]?.metrics.revenue?.value).toBe(100);
  });
  it('accepts only USD, not EUR', () => {
    expect(selectAnnualFacts(facts({ Revenues: [] }, { EUR: [row()] }), null).years).toHaveLength(0);
  });
  it('excludes quarterly and non-10-K forms', () => {
    expect(selectAnnualFacts(facts({ Revenues: [row({ fp: 'Q4' }), row({ form: '20-F' }), row({ form: '10-Q' })] }), null).years).toHaveLength(0);
  });
  it('accepts flow durations 350 through 380 days only', () => {
    for (const [start, accepted] of [['2022-01-15', true], ['2021-12-16', true], ['2022-01-16', false], ['2021-12-15', false], ['2022-10-01', false]] as const) {
      expect(selectAnnualFacts(facts({ Revenues: [row({ start })] }), null).years.length).toBe(accepted ? 1 : 0);
    }
  });
  it('prefers an eligible 10-K over a 10-K/A', () => {
    expect(selectAnnualFacts(facts({ Revenues: [row({ form: '10-K/A', filed: '2023-01-20', val: 90 }), row()] }), null).years[0]?.metrics.revenue?.value).toBe(100);
  });
  it('uses 10-K/A only when no eligible 10-K exists as of the requested date', () => {
    expect(selectAnnualFacts(facts({ Revenues: [row({ form: '10-K/A', val: 90 }), row({ filed: '2023-03-01' })] }), null, { asOfDate: '2023-02-02' }).years[0]?.metrics.revenue?.value).toBe(90);
  });
  it('uses the first available revenue fallback per year', () => {
    expect(selectAnnualFacts(facts({ ...revenue, SalesRevenueNet: [row({ val: 200 })], RevenueFromContractWithCustomerExcludingAssessedTax: [row({ val: 300 })] }), null).years[0]?.metrics.revenue).toMatchObject({ tag: 'RevenueFromContractWithCustomerExcludingAssessedTax', value: 300 });
    expect(selectAnnualFacts(facts({ ...revenue, SalesRevenueNet: [row({ val: 200 })] }), null).years[0]?.metrics.revenue?.tag).toBe('Revenues');
  });
  it('uses the specified cost, depreciation, debt and securities fallback order', () => {
    const result = selectAnnualFacts(facts({ ...revenue, CostOfGoodsAndServicesSold: [row({ val: 60 })], Depreciation: [row({ val: 7 })], LongTermDebt: [instant({ val: 80 })], LongTermInvestments: [instant({ val: 9 })] }), null);
    expect(result.years[0]?.metrics.costOfRevenue).toMatchObject({ tag: 'CostOfGoodsAndServicesSold', value: 60 });
    expect(result.years[0]?.metrics.depreciation).toMatchObject({ tag: 'Depreciation', value: 7 });
    expect(result.years[0]?.metrics.longTermDebt).toMatchObject({ tag: 'LongTermDebt', value: 80 });
    expect(result.years[0]?.metrics.securities).toMatchObject({ tag: 'LongTermInvestments', value: 9 });
  });
  it('keeps both 52/53-week years that end in the same calendar year', () => {
    const result = selectAnnualFacts(facts({ Revenues: [
      row({ start: '2021-01-03', end: '2022-01-01', filed: '2022-02-20', val: 90 }),
      row({ start: '2022-01-02', end: '2022-12-31', val: 100 }),
    ] }), null);
    expect(result.years.map(y => [y.fy, y.periodEnd, y.metrics.revenue?.value])).toEqual([[2022, '2022-12-31', 100], [2021, '2022-01-01', 90]]);
  });
  it('selects balance instants only at the fiscal year end', () => {
    const result = selectAnnualFacts(facts({ ...revenue, Assets: [instant({ end: '2022-09-30', val: 50 }), instant({ val: 250 }), row({ val: 900 })] }), null);
    expect(result.years[0]?.metrics.totalAssets?.value).toBe(250);
  });
  it('sums current and noncurrent contract liabilities with each component provenance', () => {
    const result = selectAnnualFacts(facts({ ...revenue, ContractWithCustomerLiabilityCurrent: [instant({ val: 30 })], ContractWithCustomerLiabilityNoncurrent: [instant({ val: 20, filed: '2023-02-02', accn: 'other' })], DeferredRevenueCurrent: [instant({ val: 999 })] }), null).years[0]?.metrics.deferredRevenue;
    expect(result?.value).toBe(50);
    expect(result?.components).toHaveLength(2);
    expect(result?.filed).toBe('2023-02-02');
    expect(result?.components?.[1]?.accession).toBe('other');
  });
  it('marks current-only deferred revenue explicitly', () => {
    expect(selectAnnualFacts(facts({ ...revenue, DeferredRevenueCurrent: [instant({ val: 10 })] }), null).years[0]?.metrics.deferredRevenue).toMatchObject({ value: 10, note: 'current only', tag: 'DeferredRevenueCurrent' });
  });
  it('returns null and Insufficient data without estimating missing metrics', () => {
    const year = selectAnnualFacts(facts(revenue), null).years[0];
    expect(year?.metrics.inventory).toBeNull();
    expect(year?.missingReasons.inventory).toBe('Insufficient data');
    expect(year?.metrics.deferredRevenue).toBeNull();
  });
  it('preserves genuine zero values', () => {
    expect(selectAnnualFacts(facts({ ...revenue, NetIncomeLoss: [row({ val: 0 })] }), null).years[0]?.metrics.netIncome?.value).toBe(0);
  });
  it('limits requested years without filling gaps', () => {
    const data = facts({ Revenues: [row(), row({ start: '2020-01-01', end: '2020-12-31', fy: 2020, filed: '2021-02-01' })] });
    expect(selectAnnualFacts(data, null, { years: 1 }).years.map(year => year.fy)).toEqual([2022]);
    expect(selectAnnualFacts(data, null, { years: 5 }).years.map(year => year.fy)).toEqual([2022, 2020]);
  });
  it('rejects invalid dates and year limits', () => {
    expect(() => selectAnnualFacts(facts(revenue), null, { asOfDate: '2023-02-30' })).toThrow();
    expect(() => selectAnnualFacts(facts(revenue), null, { years: 0 })).toThrow();
    expect(() => selectAnnualFacts(facts(revenue), null, { years: 31 })).toThrow();
  });
});