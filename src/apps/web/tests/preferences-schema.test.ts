import { expect, test } from 'vitest';
import { preferencesSchema } from '../src/features/notifications/preferences-schema';

const channels = { email: true, push: true };
const body = (quietHours: { start: string; end: string } | null) => ({
  categories: {
    sessions: channels,
    checkins: channels,
    support: channels,
    suggestions: channels,
    announcements: channels,
  },
  quietHours,
  timeZone: 'Asia/Dhaka',
  locale: 'en',
  version: 0,
});

test('preferences schema rejects 24:00 and accepts a wrap such as 22:00 to 07:00', () => {
  expect(preferencesSchema.safeParse(body({ start: '22:00', end: '07:00' })).success).toBe(true);
  expect(preferencesSchema.safeParse(body({ start: '22:00', end: '24:00' })).success).toBe(false);
  expect(preferencesSchema.safeParse(body({ start: '', end: '07:00' })).success).toBe(false);
  expect(preferencesSchema.safeParse(body(null)).success).toBe(true);
});
