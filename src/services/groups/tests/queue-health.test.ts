import { expect, test } from 'vitest';
import { ageBand } from '../src/application/queue-health.js';

test('age bands split at one hour and one day', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms);
  expect(ageBand(ago(59 * 60_000), now)).toBe('under_hour');
  expect(ageBand(ago(3_600_000), now)).toBe('hours');
  expect(ageBand(ago(24 * 3_600_000 - 1), now)).toBe('hours');
  expect(ageBand(ago(24 * 3_600_000), now)).toBe('day_plus');
});
