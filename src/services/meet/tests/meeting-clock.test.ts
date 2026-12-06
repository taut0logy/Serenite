import { expect, test } from 'vitest';
import { facilitatorDeadline, isOver, warnAt } from '../src/domain/meeting-clock.js';

const ends = new Date('2026-12-06T11:00:00Z');

test('warnAt subtracts the warning window', () => {
  expect(warnAt(ends, 300_000)).toEqual(new Date('2026-12-06T10:55:00Z'));
});

test('facilitatorDeadline is null without an absence, else since plus the limit', () => {
  expect(facilitatorDeadline(null, 1000)).toBeNull();
  expect(facilitatorDeadline(ends, 1000)).toEqual(new Date(ends.getTime() + 1000));
});

test('isOver at and after the end', () => {
  expect(isOver(ends, new Date(ends.getTime() - 1))).toBe(false);
  expect(isOver(ends, ends)).toBe(true);
});
