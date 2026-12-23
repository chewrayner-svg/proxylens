import { describe, expect, it } from 'vitest';
import { severeConflicts, takeawayFindings, voteTakeaway, reportShareUrl } from './report-ux';
import { DEFAULT_POLICY, PRESETS, decodePolicy } from './house-policy/policy';
import { glossaryParts, glossaryScopes } from './glossary';

describe('report shortcuts', () => {
  it('selects the highest severity and first existing positive without rewriting titles', () => {
    const flags = [{ title: 'Low issue', severity: 'low' as const }, { title: 'Board strength', severity: 'positive' as const }, { title: 'Big risk', severity: 'high' as const }, { title: 'Second high', severity: 'high' as const }];
    expect(takeawayFindings(flags)).toEqual({ risk: flags[2], strength: flags[1] });
    expect(flags.map(f => f.title)).toEqual(['Low issue', 'Board strength', 'Big risk', 'Second high']);
  });
  it('alerts only on verified high-severity conflicts', () => {
    const flags = [
      { category: 'Conflicts', severity: 'high' as const, verified: true, title: 'Supplier loan' },
      { category: 'Conflicts', severity: 'high' as const, verified: false, title: 'Unverified' },
      { category: 'Conflicts', severity: 'medium' as const, verified: true, title: 'Small lease' },
      { category: 'Conflicts', severity: 'positive' as const, verified: true, title: 'Clean' },
      { category: 'Board', severity: 'high' as const, verified: true, title: 'Not a conflict' },
    ];
    expect(severeConflicts(flags).map(f => f.title)).toEqual(['Supplier loan']);
    expect(severeConflicts([])).toEqual([]);
  });
  it('counts displayed votes and handles no shareholder vote', () => {
    expect(voteTakeaway([{ guidance: 'For' }, { guidance: 'Against' }, { guidance: 'Case by case' }])).toBe('Against 1 of 3 resolutions');
    expect(voteTakeaway([])).toBe('No upcoming shareholder vote');
  });
  it('shares each preset id with no model call or data changes', () => {
    for (const preset of PRESETS) {
      const url = new URL(reportShareUrl('https://proxylens.lovable.app/report/TSLA#findings', preset));
      expect(url.searchParams.get('lens')).toBe(preset.id);
      expect(url.searchParams.has('policy')).toBe(false);
      expect(url.hash).toBe('');
    }
  });
  it('roundtrips a custom lens', () => {
    const custom = { ...structuredClone(DEFAULT_POLICY), id: 'mine', name: 'My lens' };
    const url = new URL(reportShareUrl('https://proxylens.lovable.app/report/MNSO', custom));
    const encoded = url.searchParams.get('policy');
    expect(encoded).toBeTruthy();
    if (!encoded) throw new Error('Missing custom lens');
    expect(decodePolicy(encoded)).toEqual(custom);
  });
  it('never adds lens or policy information to a private capability URL', () => {
    const href = 'https://proxylens.lovable.app/private/doc/7b8c9d';
    expect(reportShareUrl(href, DEFAULT_POLICY, true)).toBe(href);
  });
  it('annotates only the first term per section and keeps text verbatim', () => {
    const seen = new Set<string>();
    const text = 'Lead independent director and independent director; TSR then TSR.';
    const parts = glossaryParts(text, seen);
    expect(parts.map(p => p.text).join('')).toBe(text);
    expect(parts.filter(p => p.definition).map(p => p.text)).toEqual(['Lead independent director', 'independent director', 'TSR']);
    expect(glossaryParts('TSR', seen).filter(p => p.definition)).toHaveLength(0);
    expect(glossaryParts('TSR', new Set()).filter(p => p.definition)).toHaveLength(1);
  });
  it('keeps glossary snapshots deterministic across repeated renders', () => {
    const scopes = glossaryScopes(['TSR is disclosed.', 'TSR again.']);
    const first = scopes[0], second = scopes[1];
    if (!first || !second) throw new Error('Missing glossary scope');
    expect(glossaryParts('TSR is disclosed.', new Set(first)).filter(p => p.definition)).toHaveLength(1);
    expect(glossaryParts('TSR is disclosed.', new Set(first)).filter(p => p.definition)).toHaveLength(1);
    expect(glossaryParts('TSR again.', new Set(second)).filter(p => p.definition)).toHaveLength(0);
  });
});