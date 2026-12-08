import { fromBase64Url } from '@serenite/crypto';

const SKEW_MS = 60_000;
const MAX_MS = 300_000;

const reusableUntil = (token: string, now: number): number => {
  try {
    const payload = new TextDecoder().decode(fromBase64Url(token.split('.')[1] ?? ''));
    const { exp } = JSON.parse(payload) as { exp?: unknown };
    return typeof exp === 'number' ? Math.min(exp * 1000 - SKEW_MS, now + MAX_MS) : now;
  } catch {
    return now;
  }
};

export function createTokenCache(now: () => number = Date.now) {
  let cached: { token: string; until: number } | null = null;
  let pending: Promise<string> | null = null;
  let generation = 0;
  return {
    get(fetchToken: () => Promise<string>): Promise<string> {
      if (cached && now() < cached.until) return Promise.resolve(cached.token);
      if (pending) return pending;
      const gen = generation;
      const request = fetchToken()
        .then((token) => {
          if (gen === generation) cached = { token, until: reusableUntil(token, now()) };
          return token;
        })
        .finally(() => {
          if (pending === request) pending = null;
        });
      pending = request;
      return request;
    },
    clear(): void {
      generation += 1;
      cached = null;
      pending = null;
    },
  };
}

export const tokenCache = createTokenCache();
