import { expect, test } from 'vitest';
import { sessionState, tokenRefusal } from '../src/domain/token-window.js';

const starts = new Date('2026-12-10T12:00:00Z');
const o = {
  status: 'scheduled' as const,
  startsAt: starts,
  endsAt: new Date('2026-12-10T13:00:00Z'),
  endedAt: null,
};
const at = (iso: string) => new Date(iso);

test('tokenRefusal: cancelled, 11 minutes early, exactly 10 minutes early ok, after end', () => {
  expect(tokenRefusal({ ...o, status: 'cancelled' }, starts)).toBe('occurrence.cancelled');
  expect(tokenRefusal(o, at('2026-12-10T11:49:00Z'))).toBe('occurrence.not_open');
  expect(tokenRefusal(o, at('2026-12-10T11:50:00Z'))).toBeNull();
  expect(tokenRefusal(o, at('2026-12-10T12:59:59Z'))).toBeNull();
  expect(tokenRefusal(o, at('2026-12-10T13:00:00Z'))).toBe('occurrence.ended');
});

test('tokenRefusal: endedAt set is occurrence.ended even inside the window', () => {
  const endedAt = at('2026-12-10T12:20:00Z');
  expect(tokenRefusal({ ...o, endedAt }, at('2026-12-10T12:30:00Z'))).toBe('occurrence.ended');
});

test('sessionState: upcoming, live, ended by endedAt or by the clock', () => {
  const liveAt = at('2026-12-10T12:01:00Z');
  expect(sessionState({ ...o, liveAt: null }, at('2026-12-10T12:30:00Z'))).toBe('upcoming');
  expect(sessionState({ ...o, liveAt }, at('2026-12-10T12:30:00Z'))).toBe('live');
  expect(
    sessionState({ ...o, liveAt, endedAt: at('2026-12-10T12:20:00Z') }, at('2026-12-10T12:30:00Z')),
  ).toBe('ended');
  expect(sessionState({ ...o, liveAt }, at('2026-12-10T13:00:00Z'))).toBe('ended');
});
