/** Injectable cache/retry logic, shared by the server adapter and concrete-value tests. */
export const SEC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export type SecCacheDependencies = {
  now: () => number;
  read: (url: string) => Promise<{ payload: unknown; expiresAt: number } | null>;
  write: (url: string, payload: unknown, fetchedAt: number, expiresAt: number) => Promise<void>;
  reserve: () => Promise<number>;
  wait: (ms: number) => Promise<void>;
  fetchJson: (url: string) => Promise<unknown>;
};
export function assertSecJsonUrl(url: string): void {
  if (url === 'https://www.sec.gov/files/company_tickers.json') return;
  if (/^https:\/\/data\.sec\.gov\/(submissions\/CIK\d{10}\.json|api\/xbrl\/companyfacts\/CIK\d{10}\.json)$/.test(url)) return;
  throw new Error('Unsupported SEC accounting URL.');
}
export async function cachedSecJson(url: string, deps: SecCacheDependencies): Promise<unknown> {
  assertSecJsonUrl(url);
  const cached = await deps.read(url);
  if (cached && cached.expiresAt > deps.now()) return cached.payload;
  for (let attempt = 0; attempt < 4; attempt++) {
    await deps.wait(Math.max(0, await deps.reserve() - deps.now()));
    try {
      const payload = await deps.fetchJson(url);
      const fetchedAt = deps.now();
      await deps.write(url, payload, fetchedAt, fetchedAt + SEC_CACHE_TTL_MS);
      return payload;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!/SEC EDGAR returned (429|5\d\d)\b/.test(message) || attempt === 3) throw error;
      await deps.wait(500 * 2 ** attempt);
    }
  }
  throw new Error('SEC data is temporarily unavailable. Please try again.');
}