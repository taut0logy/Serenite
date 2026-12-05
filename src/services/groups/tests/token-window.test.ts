import { expect, test } from 'vitest';
import { tokenRefusal } from '../src/domain/token-window.js';

const starts = new Date('2026-12-10T12:00:00Z');
const o = {
  status: 'scheduled' as const,
  startsAt: starts,
  endsAt: new Date('2026-12-10T13:00:00Z'),
};
const at = (iso: string) => new Date(iso);

test('tokenRefusal: cancelled, 11 minutes early, exactly 10 minutes early ok, after end', () => {
  expect(tokenRefusal({ ...o, status: 'cancelled' }, starts)).toBe('occurrence.cancelled');
  expect(tokenRefusal(o, at('2026-12-10T11:49:00Z'))).toBe('occurrence.not_open');
  expect(tokenRefusal(o, at('2026-12-10T11:50:00Z'))).toBeNull();
  expect(tokenRefusal(o, at('2026-12-10T12:59:59Z'))).toBeNull();
  expect(tokenRefusal(o, at('2026-12-10T13:00:00Z'))).toBe('occurrence.ended');
});
