import { expect, test } from 'vitest';
import { groupFormSchema, scheduleFormSchema } from '../src/features/group-admin/schemas';
import { zonedFields, zonedInstant } from '../src/features/group-admin/zoned-time';

const m = (key: string) => key;
const SEED = {
  depression: '0',
  anxiety: '1.5',
  trauma: '-4',
  sleep: '4',
  social: '0',
  selfWorth: '0',
};
const group = {
  name: 'Evening circle',
  description: '',
  tags: 'sleep, worry',
  minBand: 'MILD',
  maxBand: 'MODERATE',
  capacity: '8',
  seed: SEED,
};
const issues = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => result.error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? [];

test('group form schema mirrors the API limits (seed range, capacity 3..12, tags, maxBand >= minBand)', () => {
  const schema = groupFormSchema(m);
  const ok = schema.parse(group);
  expect(ok.capacity).toBe(8);
  expect(ok.tags).toEqual(['sleep', 'worry']);
  expect(ok.seed?.anxiety).toBe(1.5);
  expect(schema.parse({ ...group, seed: undefined }).seed).toBeUndefined();

  const bad = (patch: object) => issues(schema.safeParse({ ...group, ...patch }));
  expect(bad({ capacity: '2' })).toEqual(['capacity:capacityRange']);
  expect(bad({ capacity: '13' })).toEqual(['capacity:capacityRange']);
  expect(bad({ capacity: '7.5' })).toEqual(['capacity:capacityRange']);
  expect(bad({ capacity: '' })).toEqual(['capacity:required']);
  expect(bad({ seed: { ...SEED, sleep: '4.1' } })).toEqual(['seed.sleep:seedRange']);
  expect(bad({ seed: { ...SEED, social: 'x' } })).toEqual(['seed.social:number']);
  expect(bad({ tags: 'a,b,c,d,e,f' })).toEqual(['tags:tagsMany']);
  expect(bad({ tags: 'x'.repeat(25) })).toEqual(['tags.0:tagLong']);
  expect(bad({ name: ' ' })).toEqual(['name:nameRequired']);
  expect(bad({ name: 'n'.repeat(81) })).toEqual(['name:nameLong']);
  expect(bad({ description: 'd'.repeat(501) })).toEqual(['description:descriptionLong']);
  expect(bad({ minBand: 'SEVERE', maxBand: 'MILD' })).toEqual(['maxBand:bandOrder']);
});

const schedule = {
  cadence: 'weekly',
  weekday: '2',
  dayOfMonth: '',
  time: '18:30',
  durationMinutes: '60',
  timezone: 'Asia/Dhaka',
  anchorDate: '2026-12-10',
};

test('schedule schema requires weekday for weekly and dayOfMonth for monthly', () => {
  const schema = scheduleFormSchema(m);
  expect(schema.parse(schedule)).toEqual({
    cadence: 'weekly',
    weekday: 2,
    time: '18:30',
    durationMinutes: 60,
    timezone: 'Asia/Dhaka',
    anchorDate: '2026-12-10',
  });
  expect(issues(schema.safeParse({ ...schedule, weekday: '' }))).toEqual([
    'weekday:weekdayRequired',
  ]);
  expect(issues(schema.safeParse({ ...schedule, cadence: 'biweekly', weekday: '7' }))).toEqual([
    'weekday:weekdayRequired',
  ]);
  expect(issues(schema.safeParse({ ...schedule, cadence: 'monthly' }))).toEqual([
    'dayOfMonth:dayOfMonthRequired',
  ]);
  const monthly = schema.parse({ ...schedule, cadence: 'monthly', dayOfMonth: '31', weekday: '' });
  expect(monthly).toMatchObject({ cadence: 'monthly', dayOfMonth: 31 });
  expect(monthly).not.toHaveProperty('weekday');
});

test('schedule schema keeps the API limits for time, duration, zone and date', () => {
  const bad = (patch: object) => issues(scheduleFormSchema(m).safeParse({ ...schedule, ...patch }));
  expect(bad({ time: '24:00' })).toEqual(['time:timeInvalid']);
  expect(bad({ durationMinutes: '29' })).toEqual(['durationMinutes:durationRange']);
  expect(bad({ durationMinutes: '181' })).toEqual(['durationMinutes:durationRange']);
  expect(bad({ timezone: 'Mars/Base' })).toEqual(['timezone:timezoneInvalid']);
  expect(bad({ anchorDate: '10/12/2026' })).toEqual(['anchorDate:dateInvalid']);
});

test('zoned time converts wall time in a zone to the instant and back', () => {
  expect(zonedInstant('2026-12-10', '18:30', 'Asia/Dhaka').toISOString()).toBe(
    '2026-12-10T12:30:00.000Z',
  );
  expect(zonedInstant('2026-07-01', '09:00', 'Europe/London').toISOString()).toBe(
    '2026-07-01T08:00:00.000Z',
  );
  expect(zonedInstant('2026-12-01', '09:00', 'Europe/London').toISOString()).toBe(
    '2026-12-01T09:00:00.000Z',
  );
  expect(zonedFields(new Date('2026-12-10T12:30:00Z'), 'Asia/Dhaka')).toEqual({
    date: '2026-12-10',
    time: '18:30',
  });
});
