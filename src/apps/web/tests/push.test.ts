import { expect, test } from 'vitest';
import { ownsSubscription, pushSupportFor } from '../src/features/notifications/push';

const env = { serviceWorker: true, pushManager: true, ios: false, standalone: false };

test('pushSupport: no PushManager is unsupported; iOS Safari not standalone is needs-install', () => {
  expect(pushSupportFor(env)).toBe('supported');
  expect(pushSupportFor({ ...env, pushManager: false })).toBe('unsupported');
  expect(pushSupportFor({ ...env, pushManager: false, ios: true })).toBe('needs-install');
  expect(pushSupportFor({ ...env, ios: true, standalone: true })).toBe('supported');
});

test('ownsSubscription: only a record for this user and endpoint keeps the subscription', () => {
  const saved = { endpoint: 'https://p/1', id: 'd1', userId: 'a' };
  expect(ownsSubscription(saved, 'https://p/1', 'a')).toBe(true);
  expect(ownsSubscription(saved, 'https://p/1', 'b')).toBe(false);
  expect(ownsSubscription(saved, 'https://p/2', 'a')).toBe(false);
  expect(ownsSubscription({ endpoint: 'https://p/1', id: 'd1' }, 'https://p/1', 'a')).toBe(false);
  expect(ownsSubscription(null, 'https://p/1', 'a')).toBe(false);
});
