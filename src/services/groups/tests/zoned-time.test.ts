import { expect, test } from 'vitest';
import { isTimeZone, localDate, zonedToUtc } from '../src/domain/zoned-time.js';

const iso = (d: Date) => d.toISOString();

test('Asia/Dhaka 18:00 is 12:00Z and localDate reads it back', () => {
  const at = zonedToUtc('2026-12-06', '18:00', 'Asia/Dhaka');
  expect(iso(at)).toBe('2026-12-06T12:00:00.000Z');
  expect(localDate(new Date('2026-12-06T19:00:00Z'), 'Asia/Dhaka')).toBe('2026-12-07');
});

test('a nonexistent London time on spring-forward day moves forward by the gap', () => {
  const at = zonedToUtc('2026-03-29', '01:30', 'Europe/London');
  expect(iso(at)).toBe('2026-03-29T01:30:00.000Z');
  expect(at.toLocaleString('en-GB', { timeZone: 'Europe/London' })).toContain('02:30');
});

test('an ambiguous London time in October takes the earlier instant', () => {
  expect(iso(zonedToUtc('2026-10-25', '01:30', 'Europe/London'))).toBe('2026-10-25T00:30:00.000Z');
  expect(iso(zonedToUtc('2026-10-26', '01:30', 'Europe/London'))).toBe('2026-10-26T01:30:00.000Z');
});

test('a zone that falls back at midnight still resolves', () => {
  expect(iso(zonedToUtc('2026-11-01', '01:30', 'America/New_York'))).toBe(
    '2026-11-01T05:30:00.000Z',
  );
});

test('isTimeZone accepts IANA names and refuses others', () => {
  expect(isTimeZone('Asia/Dhaka')).toBe(true);
  expect(isTimeZone('Mars/Olympus')).toBe(false);
});
