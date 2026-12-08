import { toBase64Url } from '@serenite/crypto';
import { expect, test } from 'vitest';
import { createTokenCache } from '../src/features/auth/token-cache';

const jwt = (exp: number) =>
  `h.${toBase64Url(new TextEncoder().encode(JSON.stringify({ exp })))}.s`;

const setup = () => {
  let now = 1_000_000;
  let calls = 0;
  const cache = createTokenCache(() => now);
  const fetchToken = () => {
    calls += 1;
    return Promise.resolve(jwt(now / 1000 + 600));
  };
  return {
    cache,
    get: () => cache.get(fetchToken),
    calls: () => calls,
    advance: (ms: number) => (now += ms),
  };
};

test('reuses a token until shortly before its expiry, at most five minutes', async () => {
  const t = setup();
  const first = await t.get();
  t.advance(299_000);
  expect(await t.get()).toBe(first);
  t.advance(2_000);
  await t.get();
  expect(t.calls()).toBe(2);
});

test('concurrent callers share one fetch', async () => {
  const t = setup();
  await Promise.all([t.get(), t.get(), t.get()]);
  expect(t.calls()).toBe(1);
});

test('clear drops the token and a fetch in flight does not refill it', async () => {
  const t = setup();
  const inFlight = t.get();
  t.cache.clear();
  await inFlight;
  await t.get();
  expect(t.calls()).toBe(2);
});

test('a token without a readable expiry is not reused', async () => {
  const cache = createTokenCache(() => 0);
  let calls = 0;
  const fetchToken = () => Promise.resolve(`opaque-${(calls += 1)}`);
  await cache.get(fetchToken);
  await cache.get(fetchToken);
  expect(calls).toBe(2);
});
