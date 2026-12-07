import { expect, test } from 'vitest';
import { addDays, isoWeek, utcDay } from '../src/domain/days.js';

test('utcDay cuts an ISO time to its UTC calendar day across a +06:00 midnight', () => {
  expect(utcDay('2026-03-02T01:30:00+06:00')).toBe('2026-03-01');
  expect(utcDay('2026-03-02T23:59:59Z')).toBe('2026-03-02');
});

test('addDays crosses month and year ends', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

test('isoWeek follows ISO 8601 at year edges', () => {
  expect(isoWeek('2026-01-01')).toBe('2026-W01');
  expect(isoWeek('2027-01-01')).toBe('2026-W53');
  expect(isoWeek('2026-12-28')).toBe('2026-W53');
});
