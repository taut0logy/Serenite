import { expect, test } from 'vitest';
import { inQuietHours } from '../src/domain/quiet-hours.js';

const night = { start: '22:00', end: '07:00' };
const at = (iso: string) => new Date(iso);

test('quiet hours 22:00-07:00 in Asia/Dhaka: 23:30 and 06:59 local are quiet, 07:00 is not', () => {
  expect(inQuietHours(night, 'Asia/Dhaka', at('2026-12-07T17:30:00Z'))).toBe(true);
  expect(inQuietHours(night, 'Asia/Dhaka', at('2026-12-07T00:59:00Z'))).toBe(true);
  expect(inQuietHours(night, 'Asia/Dhaka', at('2026-12-07T01:00:00Z'))).toBe(false);
  expect(inQuietHours(night, 'Asia/Dhaka', at('2026-12-07T12:00:00Z'))).toBe(false);
});

test('quiet hours equal start and end are off; an unknown zone uses UTC', () => {
  const same = { start: '08:00', end: '08:00' };
  expect(inQuietHours(same, 'UTC', at('2026-12-07T08:00:00Z'))).toBe(false);
  expect(inQuietHours(null, 'UTC', at('2026-12-07T03:00:00Z'))).toBe(false);
  expect(inQuietHours(night, 'Not/AZone', at('2026-12-07T23:00:00Z'))).toBe(true);
  expect(inQuietHours({ start: '01:00', end: '05:00' }, 'UTC', at('2026-12-07T05:00:00Z'))).toBe(
    false,
  );
});
