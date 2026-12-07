import { expect, test } from 'vitest';
import { needsRegistration, pushSupportFor } from '../src/features/notifications/push';

const env = { serviceWorker: true, pushManager: true, ios: false, standalone: false };

test('pushSupport: no PushManager is unsupported; iOS Safari not standalone is needs-install', () => {
  expect(pushSupportFor(env)).toBe('supported');
  expect(pushSupportFor({ ...env, pushManager: false })).toBe('unsupported');
  expect(pushSupportFor({ ...env, pushManager: false, ios: true })).toBe('needs-install');
  expect(pushSupportFor({ ...env, ios: true, standalone: true })).toBe('supported');
});

test('needsRegistration: a record for another user or endpoint, or none, means register again', () => {
  const saved = { endpoint: 'https://p/1', id: 'd1', userId: 'a' };
  expect(needsRegistration(saved, 'https://p/1', 'a')).toBe(false);
  expect(needsRegistration(saved, 'https://p/1', 'b')).toBe(true);
  expect(needsRegistration(saved, 'https://p/2', 'a')).toBe(true);
  expect(needsRegistration({ endpoint: 'https://p/1', id: 'd1' }, 'https://p/1', 'a')).toBe(true);
  expect(needsRegistration(null, 'https://p/1', 'a')).toBe(true);
});
