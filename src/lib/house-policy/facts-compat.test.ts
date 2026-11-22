import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY } from './policy';
import { evaluateReport } from './evaluate';
import { needsFactsUpgrade, V3_ONLY_FACTS } from './facts';
import { fixture } from './policy.test';

function v2Report() {
  const r = fixture();
  const facts = { ...r.facts } as Record<string, unknown>;
  for (const k of V3_ONLY_FACTS) delete facts[k];
  return { ...r, facts: facts as never, facts_meta: { version: 2, model: 'x', seconds: 0, citations_verified: 0, citations_total: 0 } };
}
describe('facts version compatibility', () => {
  it('evaluates v2 facts, and disabling key_person changes the overall score', () => {
    const r = v2Report();
    const base = evaluateReport(r, DEFAULT_POLICY);
    expect(base.facts_ready).toBe(true);
    const off = structuredClone(DEFAULT_POLICY); off.rules['key_person']!.enabled = false;
    expect(evaluateReport(r, off).score.overall).not.toBe(base.score.overall);
  });
  it('treats version 1 facts as pending', () => {
    const r = { ...v2Report(), facts_meta: { version: 1, model: 'x', seconds: 0, citations_verified: 0, citations_total: 0 } };
    expect(evaluateReport(r, DEFAULT_POLICY).facts_ready).toBe(false);
  });
  it('only re-extracts v2 facts for financials and industrial', () => {
    const m = { version: 2 };
    expect(needsFactsUpgrade(m, 'tech')).toBe(false);
    expect(needsFactsUpgrade(m, 'default')).toBe(false);
    expect(needsFactsUpgrade(m, undefined)).toBe(false);
    expect(needsFactsUpgrade(m, 'financials')).toBe(true);
    expect(needsFactsUpgrade(m, 'industrial')).toBe(true);
    expect(needsFactsUpgrade({ version: 3 }, 'industrial')).toBe(false);
  });
});
