import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { groupBody, startGroups, type Harness } from './harness.js';
import { addUser, joinGroup } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_roster', { consumers: false });
});
afterAll(async () => {
  await h.stop();
});

test('the facilitator and admins see the roster; anyone else gets 404', async () => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, minBand: 'MILD', maxBand: 'MILD' }),
  );
  const { id } = (await res.json()) as { id: string };
  const lead = `user-${randomUUID()}`;
  const other = `user-${randomUUID()}`;
  const member = `user-${randomUUID()}`;
  await addUser(h, lead, 'Fatema Khan', ['user', 'facilitator']);
  await addUser(h, other, 'Omar Ali', ['user', 'facilitator']);
  await addUser(h, member, 'Rina Akter');
  await joinGroup(h, member, id);
  expect((await h.admin$('PUT', `/v1/groups/${id}/facilitator`, { userId: lead })).status).toBe(
    200,
  );

  const path = `/v1/groups/${id}/roster`;
  const ok = await h.call(['user', 'facilitator'], 'GET', path, undefined, lead);
  expect(await ok.json()).toEqual([{ userId: member, name: 'Rina' }]);
  expect((await h.admin$('GET', path)).status).toBe(200);
  for (const [roles, user] of [
    [['user', 'facilitator'], other],
    [['user'], member],
  ] as const) {
    expect((await h.call([...roles], 'GET', path, undefined, user)).status).toBe(404);
  }
});
