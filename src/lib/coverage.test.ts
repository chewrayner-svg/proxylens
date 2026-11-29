import { describe, expect, it } from 'vitest';
import { applyCoverage, hasVerifiedFacts } from './coverage';
import { WEIGHTS, pyRound } from './engine/scoring';
import { privateScore } from './private/scoring';

describe('assessed-area coverage', () => {
  it('excludes five empty areas and reweights Kweichow’s three assessed areas without changing weights', () => {
    const original = { ...WEIGHTS };
    const result = applyCoverage({ Board: 56, Pay: 100, Conflicts: 94, Control: 100, Audit: 100, 'Key person': 100, Responsiveness: 100, 'Outcomes & board effectiveness': 100 }, WEIGHTS, new Set(['Board', 'Pay', 'Conflicts']));
    expect(pyRound(result.raw)).toBe(79);
    expect(result.coverage.assessed).toBe(3);
    expect(result.coverage.total).toBe(8);
    expect(result.coverage.provisional).toBe(true);
    expect(result.by_category['Control']).toBeUndefined();
    expect(WEIGHTS).toEqual(original);
  });
  it('labels fewer than half of eight areas provisional, but not exactly half', () => {
    expect(applyCoverage({}, WEIGHTS, new Set(['Board', 'Pay', 'Conflicts'])).coverage.provisional).toBe(true);
    expect(applyCoverage({}, WEIGHTS, new Set(['Board', 'Pay', 'Conflicts', 'Audit'])).coverage.provisional).toBe(false);
  });
  it('preserves the weighted score when all eight areas are assessed', () => {
    const by = { Board: 56, Pay: 82, Control: 76, 'Key person': 66, 'Outcomes & board effectiveness': 76, Conflicts: 88, Audit: 88, Responsiveness: 100 };
    const before = Object.entries(WEIGHTS).reduce((sum, [area, weight]) => sum + (by[area as keyof typeof by] ?? 0) * weight, 0) / 100;
    const result = applyCoverage(by, WEIGHTS, new Set(Object.keys(by)));
    expect(result.raw).toBe(before);
    expect(result.coverage.assessed).toBe(8);
    expect(result.coverage.provisional).toBe(false);
  });
  it('counts verified false and zero as assessed, but not null or unverified facts', () => {
    expect(hasVerifiedFacts({ value: false, verified: true })).toBe(true);
    expect(hasVerifiedFacts({ value: 0, verified: true })).toBe(true);
    expect(hasVerifiedFacts({ value: [], verified: true })).toBe(true);
    expect(hasVerifiedFacts({ value: null, verified: true })).toBe(false);
    expect(hasVerifiedFacts({ value: 42, verified: false })).toBe(false);
  });
  it('does not count zero-weight areas toward coverage or the overall average', () => {
    const result = applyCoverage({ Board: 56, Audit: 100 }, { Board: 100, Audit: 0 }, new Set(['Board', 'Audit']));
    expect(result.raw).toBe(56);
    expect(result.coverage.total).toBe(1);
    expect(result.coverage.assessed).toBe(1);
  });
  it('applies the same missing-area exclusion to confidential reports without changing their deductions', () => {
    const result = privateScore([{ category: 'Board', severity: 'high', title: 'Risk', explanation: '', policy_rule: '', evidence_quote: 'Original evidence', page: 1, verified: true }], { Board: 20, Control: 20, 'Key person': 20, 'Investor protections': 20, Conflicts: 10, Process: 10 });
    expect(result.overall).toBe(76);
    expect(result.by_category['Board']).toBe(76);
    expect(result.by_category['Control']).toBeUndefined();
    expect(result.coverage?.assessed).toBe(1);
    expect(result.coverage?.total).toBe(6);
    expect(result.coverage?.provisional).toBe(true);
  });
});