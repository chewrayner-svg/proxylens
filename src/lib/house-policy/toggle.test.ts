import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY, PRESETS, RULES } from './policy';
import { POLICY, POLICY_RULE_IDS } from '../engine/policy';
import { toggleRules, cardState, MY_POLICY_ID } from './toggle';
import { evaluateReport } from './evaluate';
import { fixture } from './policy.test';

const CONTROL = ['founder_control','dual_class','staggered','supermajority','poison_pill','special_meeting','written_consent'];
describe('policy card switches', () => {
  it('maps every RULES id exactly once and every POLICY entry', () => {
    const all = Object.values(POLICY_RULE_IDS).flat();
    for (const r of RULES) expect(all.filter(id => id === r.id)).toHaveLength(1);
    expect(all).toHaveLength(RULES.length);
    for (const [name] of POLICY) expect(POLICY_RULE_IDS[name]?.length).toBeGreaterThan(0);
  });
  it('turning Control off disables all seven control rules in My policy and leaves presets unchanged', () => {
    const before = JSON.stringify(PRESETS);
    const saved = toggleRules(DEFAULT_POLICY, PRESETS, POLICY_RULE_IDS['Control and shareholder rights'] ?? [], false);
    expect(saved.id).toBe(MY_POLICY_ID); expect(saved.name).toBe('My policy');
    for (const id of CONTROL) expect(saved.rules[id]?.enabled).toBe(false);
    expect(saved.rules['independence']?.enabled).toBe(true);
    expect(JSON.stringify(PRESETS)).toBe(before);
    expect(cardState(saved, CONTROL)).toBe('off');
  });
  it('reuses an existing My policy when the active policy is a preset', () => {
    const mine = toggleRules(DEFAULT_POLICY, PRESETS, ['tsr'], false);
    const next = toggleRules(DEFAULT_POLICY, [...PRESETS, mine], ['activist'], false);
    expect(next.rules['tsr']?.enabled).toBe(false); expect(next.rules['activist']?.enabled).toBe(false);
  });
  it('reports partly on when some mapped rules are disabled', () => {
    expect(cardState(toggleRules(DEFAULT_POLICY, PRESETS, ['key_person'], false), ['key_person','succession'])).toBe('partial');
  });
  it('a disabled rule produces no flags and no vote trigger', () => {
    const on = evaluateReport(fixture(), DEFAULT_POLICY);
    expect(on.flags.some(f => f.rule_id === 'auditor_tenure')).toBe(true);
    const off = evaluateReport(fixture(), toggleRules(DEFAULT_POLICY, PRESETS, ['auditor_tenure','non_audit_fees'], false));
    expect(off.flags.some(f => f.rule_id === 'auditor_tenure' || f.rule_id === 'non_audit_fees')).toBe(false);
    expect(off.proposals.find(p => p.number === '3')?.guidance).toBe('For');
  });
});
