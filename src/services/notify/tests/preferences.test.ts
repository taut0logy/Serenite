import { expect, test } from 'vitest';
import { DEFAULT_CATEGORIES, planChannels, withDefaults } from '../src/domain/preferences.js';

const quietNow = new Date('2026-12-07T23:00:00Z');
const quiet = { start: '22:00', end: '07:00' };

test('planChannels: staff email always on and push ignores quiet hours; 15m never emails', () => {
  const prefs = withDefaults({
    quietHours: quiet,
    categories: { staff: { email: false, push: true } } as never,
  });
  expect(planChannels('support_request', prefs, quietNow)).toEqual({ email: true, push: true });
  expect(planChannels('session_reminder_15m', prefs, quietNow)).toEqual({
    email: false,
    push: false,
  });
  expect(planChannels('session_live', withDefaults(null), quietNow).email).toBe(false);
  expect(planChannels('session_reminder_24h', prefs, quietNow)).toEqual({
    email: true,
    push: false,
  });
  expect(planChannels('rematch_proposed', withDefaults(null), quietNow)).toEqual({
    email: false,
    push: false,
  });
});

test('withDefaults fills missing categories with the R8 defaults', () => {
  const prefs = withDefaults({ categories: { support: { email: true } } as never });
  expect(prefs.categories.support).toEqual({ email: true, push: true });
  expect(prefs.categories.sessions).toEqual(DEFAULT_CATEGORIES.sessions);
  expect(prefs).toMatchObject({ quietHours: null, timeZone: 'UTC', locale: 'en', version: 0 });
  expect(withDefaults(null).categories).toEqual(DEFAULT_CATEGORIES);
});
