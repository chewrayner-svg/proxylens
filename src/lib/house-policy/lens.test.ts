import { describe, expect, it } from 'vitest';
import { PRESETS, DEFAULT_POLICY } from './policy';
import { lensDifferences, lensKind } from './lens';
const get = (id: string) => PRESETS.find(p => p.id === id)!;
describe('voting lenses', () => {
  it('maps ids to lens kinds', () => { expect(['default','owner','strict','x'].map(id => lensKind({ id }))).toEqual(['balanced','founder','strict','custom']); });
  it('Balanced has no differences', () => { expect(lensDifferences(DEFAULT_POLICY)).toEqual([]); });
  it('Strict differences come from its thresholds', () => {
    expect(lensDifferences(get('strict'))).toEqual(['Independent chair required', 'Tenure flag after 9 years for all directors', 'Outside boards limit: 3', 'Say-on-pay concern below 90%']);
  });
  it('Founder-friendly differences include exception and weights', () => {
    const d = lensDifferences(get('owner'));
    expect(d[0]).toMatch(/Founder control/); expect(d).toContain('Key person weight: 25% (Balanced 15%)');
  });
});
