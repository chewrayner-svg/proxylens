import type { Severity } from './report-types';
import { encodePolicy, PRESETS, type HousePolicy } from './house-policy/policy';

export function takeawayFindings<T extends { severity: Severity; title: string }>(flags: T[]) {
  const risk = flags.find(f => f.severity === 'high') ?? flags.find(f => f.severity === 'medium') ?? flags.find(f => f.severity === 'low');
  return { risk, strength: flags.find(f => f.severity === 'positive') };
}
export function voteTakeaway(proposals: { guidance: string }[]) {
  if (!proposals.length) return 'No upcoming shareholder vote';
  const against = proposals.filter(p => p.guidance === 'Against').length;
  return `Against ${against} of ${proposals.length} resolutions`;
}
export function reportShareUrl(href: string, policy: HousePolicy, isPrivate = false) {
  const url = new URL(href);
  url.hash = '';
  if (isPrivate) return url.toString();
  url.searchParams.delete('policy');
  url.searchParams.set('lens', policy.id);
  if (!PRESETS.some(p => p.id === policy.id)) url.searchParams.set('policy', encodePolicy(policy));
  return url.toString();
}