import { PRESETS, type HousePolicy } from './policy';
export const MY_POLICY_ID = 'my-policy';
export type CardState = 'on' | 'off' | 'partial';
export function cardState(policy: HousePolicy, ids: string[]): CardState {
  const on = ids.filter(id => policy.rules[id]?.enabled !== false).length;
  return on === ids.length ? 'on' : on === 0 ? 'off' : 'partial';
}
/** Returns the policy to save. Never mutates presets: a preset is cloned into (or applied onto an existing) "My policy". */
export function toggleRules(active: HousePolicy, policies: HousePolicy[], ids: string[], enabled: boolean): HousePolicy {
  const isPreset = PRESETS.some(p => p.id === active.id);
  const base = isPreset ? (policies.find(p => p.id === MY_POLICY_ID) ?? active) : active;
  const next = structuredClone(base);
  if (isPreset) { next.id = MY_POLICY_ID; next.name = 'My policy'; }
  for (const id of ids) { const r = next.rules[id]; if (r) r.enabled = enabled; }
  return next;
}
