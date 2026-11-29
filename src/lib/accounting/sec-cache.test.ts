import { describe, expect, it } from 'vitest';
import { cachedSecJson, SEC_CACHE_TTL_MS } from './sec-cache';
import type { SecCacheDependencies } from './sec-cache';
const url = 'https://data.sec.gov/api/xbrl/companyfacts/CIK0000000123.json';
function harness() {
  let clock = 1000, next = clock, calls = 0;
  let cached: { payload: unknown; expiresAt: number } | null = null;
  const waits: number[] = [];
  const deps: SecCacheDependencies = {
    now: () => clock,
    read: async () => cached,
    write: async (_url, payload, _fetched, expiresAt) => { cached = { payload, expiresAt }; },
    reserve: async () => { const slot = Math.max(next, clock); next = slot + 130; return slot; },
    wait: async ms => { waits.push(ms); clock += ms; },
    fetchJson: async () => { calls++; return { cik: 123 }; },
  };
  return { deps, waits, calls: () => calls, advance: (ms: number) => { clock += ms; }, cached: () => cached };
}
describe('24-hour accounting SEC cache', () => {
  it('caches exactly 24 hours and fetches again at expiry', async () => {
    const h = harness();
    await cachedSecJson(url, h.deps);
    expect(SEC_CACHE_TTL_MS).toBe(86400000);
    expect(h.cached()?.expiresAt).toBe(86401000);
    h.advance(86399999);
    await cachedSecJson(url, h.deps);
    expect(h.calls()).toBe(1);
    h.advance(1);
    await cachedSecJson(url, h.deps);
    expect(h.calls()).toBe(2);
  });
  it('reserves every cold request and waits for its slot', async () => {
    const h = harness();
    const first = 'https://data.sec.gov/submissions/CIK0000000123.json';
    h.deps.read = async () => null;
    await cachedSecJson(first, h.deps);
    await cachedSecJson(url, h.deps);
    expect(h.waits).toEqual([0, 130]);
  });
  it('backs off on 429 and 5xx then caches success', async () => {
    const h = harness(); let attempts = 0;
    h.deps.fetchJson = async () => { attempts++; if (attempts < 3) throw new Error(`SEC EDGAR returned ${attempts === 1 ? 429 : 503} for /test`); return { ok: true }; };
    expect(await cachedSecJson(url, h.deps)).toEqual({ ok: true });
    expect(attempts).toBe(3);
    expect(h.waits).toContain(500);
    expect(h.waits).toContain(1000);
  });
  it('stops after four failed attempts and never caches failure', async () => {
    const h = harness(); let attempts = 0;
    h.deps.fetchJson = async () => { attempts++; throw new Error('SEC EDGAR returned 500 for /test'); };
    await expect(cachedSecJson(url, h.deps)).rejects.toThrow('500');
    expect(attempts).toBe(4);
    expect(h.cached()).toBeNull();
  });
  it('does not retry a 404', async () => {
    const h = harness(); let attempts = 0;
    h.deps.fetchJson = async () => { attempts++; throw new Error('SEC EDGAR returned 404 for /test'); };
    await expect(cachedSecJson(url, h.deps)).rejects.toThrow('404');
    expect(attempts).toBe(1);
  });
  it('rejects arbitrary hosts, paths and credential-bearing URLs before any fetch', async () => {
    const h = harness();
    for (const bad of ['https://evil.test/companyfacts.json', 'https://data.sec.gov@evil.test/submissions/CIK0000000123.json', 'https://data.sec.gov/submissions/CIK123.json']) {
      await expect(cachedSecJson(bad, h.deps)).rejects.toThrow('Unsupported');
    }
    expect(h.calls()).toBe(0);
  });
});