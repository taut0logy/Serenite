import { expect, test } from 'vitest';
import { pushSupportFor } from '../src/features/notifications/push';

const env = { serviceWorker: true, pushManager: true, ios: false, standalone: false };

test('pushSupport: no PushManager is unsupported; iOS Safari not standalone is needs-install', () => {
  expect(pushSupportFor(env)).toBe('supported');
  expect(pushSupportFor({ ...env, pushManager: false })).toBe('unsupported');
  expect(pushSupportFor({ ...env, pushManager: false, ios: true })).toBe('needs-install');
  expect(pushSupportFor({ ...env, ios: true, standalone: true })).toBe('supported');
});
