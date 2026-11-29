import { describe, expect, it } from 'vitest';
import snapshots from '@/test/fixtures/coverage-reports.json';
import type { Report } from '../report-types';
import { evaluateReport } from './evaluate';
import { DEFAULT_POLICY } from './policy';

function company(ticker: string): Report {
  const report = snapshots.find(r => r.meta.ticker === ticker);
  if (!report) throw new Error(`Missing ${ticker} evidence fixture`);
  return report as unknown as Report;
}

describe('real-company coverage regression', () => {
  it('keeps Tesla at C/74 with all nine sector areas assessed', () => {
    const result = evaluateReport(company('TSLA'), DEFAULT_POLICY);
    expect(result.score.grade).toBe('C');
    expect(result.score.overall).toBe(74);
    expect(result.score.coverage?.assessed).toBe(9);
    expect(result.score.coverage?.total).toBe(9);
  });
  it('keeps Nvidia at C/76 with all eight areas assessed', () => {
    const result = evaluateReport(company('NVDA'), DEFAULT_POLICY);
    expect(result.score.grade).toBe('C');
    expect(result.score.overall).toBe(76);
    expect(result.score.coverage?.assessed).toBe(8);
    expect(result.score.coverage?.total).toBe(8);
  });
  it('keeps Apple’s B grade while excluding its unassessed responsiveness area', () => {
    const result = evaluateReport(company('AAPL'), DEFAULT_POLICY);
    expect(result.score.grade).toBe('B');
    expect(result.score.overall).toBe(82);
    expect(result.score.coverage?.assessed).toBe(7);
    expect(result.score.by_category['Responsiveness']).toBeUndefined();
  });
  it('changes Kweichow to provisional C/79 with three of eight areas assessed', () => {
    const input = company('X-KWEICHOW');
    const result = evaluateReport(input, DEFAULT_POLICY);
    expect(result.score.grade).toBe('C');
    expect(result.score.overall).toBe(79);
    expect(result.score.coverage).toEqual({ assessed: 3, total: 8, provisional: true, assessed_areas: ['Board', 'Pay', 'Conflicts'] });
    expect(result.score.weights).toEqual(input.score.weights);
    expect(result.flags.find(f => f.rule_id === 'independence')?.penalty).toBe(44);
    expect(result.score.by_category['Board']).toBe(56);
  });
});