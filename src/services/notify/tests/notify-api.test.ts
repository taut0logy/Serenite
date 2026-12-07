import { describe, expect, test } from 'vitest';
import { registerDevice } from '../src/application/devices.js';
import { listInbox } from '../src/application/list-inbox.js';
import { updatePreferences } from '../src/application/preferences.js';
import type { NotifyError } from '../src/application/ports.js';
import { type InboxReader, type PreferenceStore } from '../src/application/ports.js';
import { withDefaults } from '../src/domain/preferences.js';

const row = (id: string) => ({
  id,
  kind: 'support_reply' as const,
  ref: {},
  createdAt: new Date(),
  readAt: null,
});
const code = async (p: Promise<unknown>) =>
  ((await p.catch((e: unknown) => e)) as NotifyError).code;

describe('listInbox', () => {
  test('returns a cursor only when more rows exist', async () => {
    const inbox = {
      list: (_u, limit) => Promise.resolve(['a', 'b', 'c'].slice(0, limit).map(row)),
    } as InboxReader;
    expect(await listInbox(inbox, 'u', 2)).toMatchObject({
      items: [{ id: 'a' }, { id: 'b' }],
      next: 'b',
    });
    expect((await listInbox(inbox, 'u', 3)).next).toBeNull();
  });
});

describe('updatePreferences', () => {
  const store = (version: number): PreferenceStore => ({
    get: () => Promise.resolve(withDefaults({ version })),
    save: () => Promise.resolve(true),
  });
  const input = { ...withDefaults(null), categories: {} };

  test('a stale version conflicts and a good one bumps it', async () => {
    expect(await code(updatePreferences(store(2), 'u', false, { ...input, version: 1 }))).toBe(
      'notify.version_conflict',
    );
    expect((await updatePreferences(store(2), 'u', false, { ...input, version: 2 })).version).toBe(
      3,
    );
  });

  test('a lost race on save conflicts', async () => {
    const racing = { ...store(0), save: () => Promise.resolve(false) };
    expect(await code(updatePreferences(racing, 'u', false, input))).toBe(
      'notify.version_conflict',
    );
  });

  test('bad zone, bad time and staff category for non-staff are validation errors', async () => {
    expect(
      await code(updatePreferences(store(0), 'u', false, { ...input, timeZone: 'Nope/Zone' })),
    ).toBe('notify.validation');
    expect(
      await code(
        updatePreferences(store(0), 'u', false, {
          ...input,
          quietHours: { start: '24:00', end: '07:00' },
        }),
      ),
    ).toBe('notify.validation');
    const staff = { ...input, categories: { staff: { push: false } } };
    expect(await code(updatePreferences(store(0), 'u', false, staff))).toBe('notify.validation');
    expect((await updatePreferences(store(0), 'u', true, staff)).categories.staff.push).toBe(false);
  });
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
