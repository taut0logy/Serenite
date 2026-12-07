import { describe, expect, test, vi } from 'vitest';
import { registerDevice } from '../src/application/devices.js';
import { seedPreferenceDefaults, updatePreferences } from '../src/application/preferences.js';
import type { NotifyError } from '../src/application/ports.js';
import { type PreferenceStore } from '../src/application/ports.js';
import { withDefaults } from '../src/domain/preferences.js';

const code = async (p: Promise<unknown>) =>
  ((await p.catch((e: unknown) => e)) as NotifyError).code;

describe('updatePreferences', () => {
  const store = (version: number): PreferenceStore => ({
    get: () => Promise.resolve(withDefaults({ version })),
    save: () => Promise.resolve(true),
    seedDefaults: () => Promise.resolve(true),
  });
  const input = { ...withDefaults(null), categories: {} };

  test('a lost race on save conflicts', async () => {
    const racing = { ...store(0), save: () => Promise.resolve(false) };
    expect(await code(updatePreferences(racing, 'u', false, input))).toBe(
      'notify.version_conflict',
    );
  });
});

test('defaults reject an unknown time zone and pass a known one to the store', async () => {
  const seedDefaults = vi.fn(() => Promise.resolve(true));
  const store = { seedDefaults } as unknown as PreferenceStore;
  const d = { locale: 'bn', timeZone: 'Asia/Dhaka' } as const;
  expect(await code(seedPreferenceDefaults(store, 'u', { ...d, timeZone: 'Mars/Base' }))).toBe(
    'notify.validation',
  );
  expect(seedDefaults).not.toHaveBeenCalled();
  expect(await seedPreferenceDefaults(store, 'u', d)).toBe(true);
  expect(seedDefaults).toHaveBeenCalledWith('u', d);
});

test('registerDevice normalizes the endpoint and refuses one outside the allow list', async () => {
  const devices = {
    upsert: (_: string, d: { endpoint: string }) => Promise.resolve(d.endpoint),
  } as never;
  const deps = { devices, allowHosts: ['*.push.apple.com'] };
  const d = (endpoint: string) => ({ endpoint, p256dh: 'x', auth: 'y' });
  expect(await registerDevice(deps, 'u', d('https://WEB.push.apple.com:443/x#f'))).toBe(
    'https://web.push.apple.com/x',
  );
  expect(await code(registerDevice(deps, 'u', d('https://evil.test/x')))).toBe(
    'notify.push_endpoint',
  );
});
