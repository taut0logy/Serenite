import { expect, test } from 'vitest';
import { parseConfig } from '../src/config.js';

const base = { DATABASE_URL: 'postgres://x', NATS_URL: 'nats://x', NATS_PASSWORD: 'p' };

test('config: bad SCHEDULER_DAILY_AT or poll out of range throws', () => {
  expect(parseConfig(base)).toMatchObject({ dailyAt: '03:00', pollMs: 5000 });
  expect(() => parseConfig({ ...base, SCHEDULER_DAILY_AT: '3am' })).toThrow();
  expect(() => parseConfig({ ...base, SCHEDULER_DAILY_AT: '24:00' })).toThrow();
  expect(() => parseConfig({ ...base, SCHEDULER_POLL_MS: '100' })).toThrow();
  expect(() => parseConfig({ ...base, SCHEDULER_POLL_MS: '60001' })).toThrow();
  expect(() => parseConfig({})).toThrow();
});
