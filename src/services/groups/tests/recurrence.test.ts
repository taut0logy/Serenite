import { expect, test } from 'vitest';
import { isValidSchedule, slots, type Schedule } from '../src/domain/recurrence.js';

const weekly: Schedule = {
  cadence: 'weekly',
  weekday: 5,
  time: '18:00',
  durationMinutes: 60,
  timezone: 'Asia/Dhaka',
  anchorDate: '2026-01-01',
};
const range = (from: string, to: string) => [new Date(from), new Date(to)] as const;
const days = (list: Date[]) => list.map((d) => d.toISOString().slice(0, 10));

test('weekly slots from a Dhaka rule keep 18:00 Dhaka across a London DST change', () => {
  const list = slots(weekly, ...range('2026-03-20T00:00:00Z', '2026-04-10T00:00:00Z'));
  expect(days(list)).toEqual(['2026-03-20', '2026-03-27', '2026-04-03']);
  expect(new Set(list.map((d) => d.toISOString().slice(10)))).toEqual(new Set(['T12:00:00.000Z']));
  const london = list.map((d) => d.toLocaleTimeString('en-GB', { timeZone: 'Europe/London' }));
  expect(london).toEqual(['12:00:00', '12:00:00', '13:00:00']);
});

test('a London rule keeps local time across the change', () => {
  const rule = { ...weekly, weekday: 0, time: '10:00', timezone: 'Europe/London' };
  const list = slots(rule, ...range('2026-03-22T00:00:00Z', '2026-04-06T00:00:00Z'));
  expect(list.map((d) => d.toISOString())).toEqual([
    '2026-03-22T10:00:00.000Z',
    '2026-03-29T09:00:00.000Z',
    '2026-04-05T09:00:00.000Z',
  ]);
});

test('biweekly parity holds from the anchor regardless of the window start', () => {
  const rule = { ...weekly, cadence: 'biweekly' as const, anchorDate: '2026-01-02' };
  const all = days(slots(rule, ...range('2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z')));
  expect(all).toEqual(['2026-01-02', '2026-01-16', '2026-01-30', '2026-02-13', '2026-02-27']);
  const later = days(slots(rule, ...range('2026-01-20T00:00:00Z', '2026-03-01T00:00:00Z')));
  expect(later).toEqual(['2026-01-30', '2026-02-13', '2026-02-27']);
});

test('biweekly counts whole weeks from the anchor week, not from the anchor day', () => {
  const rule = { ...weekly, cadence: 'biweekly' as const, weekday: 1, anchorDate: '2026-01-02' };
  // Friday anchor: the Monday after it is in the odd week, so the first slot is a week later
  expect(days(slots(rule, ...range('2026-01-01T00:00:00Z', '2026-02-10T00:00:00Z')))).toEqual([
    '2026-01-12',
    '2026-01-26',
    '2026-02-09',
  ]);
});

test('monthly on the 31st falls on the last day of shorter months', () => {
  const rule: Schedule = {
    ...weekly,
    cadence: 'monthly',
    dayOfMonth: 31,
    anchorDate: '2026-01-01',
  };
  const list = slots(rule, ...range('2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z'));
  expect(days(list)).toEqual([
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
    '2026-05-31',
  ]);
  const leap = slots(rule, ...range('2028-02-01T00:00:00Z', '2028-03-01T00:00:00Z'));
  expect(days(leap)).toEqual(['2028-02-29']);
});

test('no slot before the anchor; none at or after the window end; start is inclusive', () => {
  const rule = { ...weekly, anchorDate: '2026-03-01' };
  const list = slots(rule, ...range('2026-02-01T00:00:00Z', '2026-03-13T12:00:00Z'));
  expect(days(list)).toEqual(['2026-03-06']);
  expect(slots(rule, ...range('2026-03-06T12:00:00Z', '2026-03-06T12:00:01Z'))).toHaveLength(1);
  expect(slots(rule, ...range('2026-03-06T00:00:00Z', '2026-03-06T12:00:00Z'))).toHaveLength(0);
});

test('a slot in a DST gap lands once and an ambiguous one lands once', () => {
  const rule = { ...weekly, weekday: 0, time: '01:30', timezone: 'Europe/London' };
  const spring = slots(rule, ...range('2026-03-28T00:00:00Z', '2026-03-30T00:00:00Z'));
  const autumn = slots(rule, ...range('2026-10-24T00:00:00Z', '2026-10-26T12:00:00Z'));
  expect([spring.length, autumn.length]).toEqual([1, 1]);
});

test('isValidSchedule needs the day field, a real zone and a real anchor date', () => {
  expect(isValidSchedule(weekly)).toBe(true);
  expect(isValidSchedule({ ...weekly, weekday: undefined })).toBe(false);
  expect(isValidSchedule({ ...weekly, cadence: 'monthly' })).toBe(false);
  expect(isValidSchedule({ ...weekly, timezone: 'Nowhere/Land' })).toBe(false);
  expect(isValidSchedule({ ...weekly, anchorDate: '2026-02-30' })).toBe(false);
});
