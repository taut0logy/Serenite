import { RT_LIMITS } from '@serenite/contracts';
import { expect, test } from 'vitest';
import { isExpired, reauthAt } from '../src/domain/auth-window.js';

const now = new Date('2026-12-07T10:00:00Z');

test('reauthAt is 60 s before exp and never in the past', () => {
  const exp = new Date(now.getTime() + 600_000);
  expect(reauthAt(exp, now).getTime()).toBe(exp.getTime() - RT_LIMITS.reauthLeadMs);
  expect(reauthAt(new Date(now.getTime() + 2000), now)).toEqual(now);
});

test('isExpired is true at exp', () => {
  expect(isExpired(now, now)).toBe(true);
  expect(isExpired(new Date(now.getTime() + 1), now)).toBe(false);
});
