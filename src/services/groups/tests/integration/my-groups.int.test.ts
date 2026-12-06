import { afterAll, beforeAll, expect, test } from 'vitest';
import { startGroups, type Harness } from './harness.js';
import { addUser, joinGroup, makeGroup, weekly } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_mine', { consumers: false });
});
afterAll(async () => {
  await h.stop();
});

const mine = async (userId: string) =>
  (
    (await (await h.call(['user'], 'GET', '/v1/groups/me', undefined, userId)).json()) as {
      memberships: Array<{ group: { id: string }; conflictsWith: string[] }>;
    }
  ).memberships;

test('groups whose upcoming sessions overlap list each other; a different hour does not', async () => {
  const a = await makeGroup(h, { schedule: weekly({ time: '12:00' }) });
  const b = await makeGroup(h, { schedule: weekly({ time: '12:30' }) });
  const c = await makeGroup(h, { schedule: weekly({ time: '18:00' }) });
  await addUser(h, 'u-mine', 'Mina');
  for (const g of [a, b, c]) await joinGroup(h, 'u-mine', g.id);
  const by = new Map((await mine('u-mine')).map((m) => [m.group.id, m.conflictsWith]));
  expect(by.get(a.id)).toEqual([b.id]);
  expect(by.get(b.id)).toEqual([a.id]);
  expect(by.get(c.id)).toEqual([]);
});

test('a cancelled session or a group the user is not in creates no conflict', async () => {
  const a = await makeGroup(h, { schedule: weekly({ time: '09:00' }) });
  const b = await makeGroup(h, { schedule: weekly({ time: '09:00' }) });
  await addUser(h, 'u-solo', 'Sol');
  await joinGroup(h, 'u-solo', a.id);
  expect((await mine('u-solo'))[0]!.conflictsWith).toEqual([]);
  await joinGroup(h, 'u-solo', b.id);
  await h.db.$executeRawUnsafe(
    `update occurrence set status = 'cancelled' where group_id = $1::uuid`,
    b.id,
  );
  expect((await mine('u-solo')).every((m) => m.conflictsWith.length === 0)).toBe(true);
});
