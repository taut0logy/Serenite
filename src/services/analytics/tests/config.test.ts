import { randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { parseConfig } from '../src/config.js';

const base = {
  DATABASE_URL: 'postgres://x',
  NATS_URL: 'nats://x',
  NATS_PASSWORD: 'p',
  AUTH_JWKS_URL: 'http://auth/jwks',
};
const key = (n: number): string => randomBytes(n).toString('base64');

test('config refuses a missing or 31-byte pseudonym key', () => {
  expect(() => parseConfig(base)).toThrow();
  expect(() => parseConfig({ ...base, ANALYTICS_PSEUDONYM_KEY: key(31) })).toThrow();
  for (const weak of [Buffer.alloc(33).toString('base64'), `${key(32)}!!`]) {
    expect(() => parseConfig({ ...base, ANALYTICS_PSEUDONYM_KEY: weak })).toThrow();
  }
  const c = parseConfig({ ...base, ANALYTICS_PSEUDONYM_KEY: key(32) });
  expect(c.pseudonymKey).toHaveLength(32);
  expect([c.rollupMs, c.lookbackDays]).toEqual([900_000, 60]);
});

test('config bounds the rollup interval and lookback', () => {
  const ok = { ...base, ANALYTICS_PSEUDONYM_KEY: key(32) };
  expect(() => parseConfig({ ...ok, ANALYTICS_ROLLUP_MS: '1000' })).toThrow();
  expect(() => parseConfig({ ...ok, ANALYTICS_LOOKBACK_DAYS: '3' })).toThrow();
});
