import { expect, test } from 'vitest';
import { createNotifications } from '../src/application/create-notifications.js';
import type { ChannelPlan, DeliveryTarget, InboxRow } from '../src/application/ports.js';
import { withDefaults } from '../src/domain/preferences.js';

const target = (deviceIds: string[], hasEmail = true): DeliveryTarget => ({
  suspended: false,
  prefs: withDefaults(null),
  hasEmail,
  deviceIds,
});

function setup(known: Record<string, DeliveryTarget>) {
  const created: Array<{ row: InboxRow; plan: ChannelPlan }> = [];
  const deps = {
    targets: {
      load: (ids: string[]) =>
        Promise.resolve(new Map(ids.filter((id) => known[id]).map((id) => [id, known[id]!]))),
    },
    inbox: {
      create(rows: InboxRow[], plan: (r: InboxRow) => ChannelPlan) {
        for (const row of rows) created.push({ row, plan: plan(row) });
        return Promise.resolve(rows.map((r) => r.userId));
      },
    },
  };
  return { deps, created };
}

const input = (userIds: string[]) => ({
  kind: 'session_reminder_24h' as const,
  userIds,
  ref: { groupId: 'g' },
  dedupeKey: (u: string) => `k:${u}`,
});

test('createNotifications plans one email task and one push task per device per row', async () => {
  const { deps, created } = setup({ a: target(['d1', 'd2']), b: target([], false) });
  expect(await createNotifications(deps, input(['a', 'b', 'a']), new Date())).toBe(2);
  expect(created.map((c) => [c.row.userId, c.row.dedupeKey, c.plan])).toEqual([
    ['a', 'k:a', { email: true, pushDevices: ['d1', 'd2'] }],
    ['b', 'k:b', { email: false, pushDevices: [] }],
  ]);
});

test('a user without a recipient row gets nothing and does not fail the event', async () => {
  const { deps, created } = setup({ a: target([]) });
  expect(await createNotifications(deps, input(['ghost', 'a']), new Date())).toBe(1);
  expect(created.map((c) => c.row.userId)).toEqual(['a']);
});
