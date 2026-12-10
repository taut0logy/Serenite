import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { groupBody, startGroups, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_people');
});
afterAll(async () => {
  await h.stop();
});

const user = () => `user-${randomUUID()}`;
const row = async (userId: string) =>
  (
    await h.db.$queryRawUnsafe<Array<{ name: string; roles: string[] }>>(
      'select name, roles from user_directory where user_id = $1',
      userId,
    )
  )[0];
const processed = async (id: string) =>
  (await h.count('select count(*) as n from kit.processed_event where event_id = $1::uuid', id)) >
  0;

test('directory ignores an older name or roles version; email never stored', async () => {
  const u = user();
  const registered = await h.register(u, 'Rahim Uddin', 2000);
  await waitFor(async () => (await row(u))?.name === 'Rahim Uddin');
  const stale = [
    await h.rename(u, 'Old Name', 1000),
    await h.setRoles(u, ['user', 'facilitator'], 3000),
    await h.setRoles(u, ['user'], 2500),
  ];
  const fresh = await h.rename(u, 'New Name', 4000);
  await waitFor(async () =>
    (await Promise.all([...stale, fresh].map((e) => processed(e.id)))).every(Boolean),
  );
  expect(await row(u)).toEqual({ name: 'New Name', roles: ['user', 'facilitator'] });
  expect(await processed(registered.id)).toBe(true);

  const dump = await h.db.$queryRawUnsafe<Array<{ t: string }>>(
    'select to_jsonb(d)::text as t from user_directory d where user_id = $1',
    u,
  );
  expect(dump[0]!.t).not.toContain('@');
});

test('facilitator: only a user whose projected roles include facilitator; losing the role unassigns and sets missingSince', async () => {
  const [lead, plain] = [user(), user()];
  await h.register(lead, 'Nadia Karim', 10);
  await h.setRoles(lead, ['user', 'facilitator'], 11);
  await h.register(plain, 'Plain Person', 10);
  await h.setRoles(plain, ['user'], 11);
  await waitFor(async () => (await row(lead))?.roles.includes('facilitator') === true);
  await waitFor(async () => (await row(plain))?.roles.includes('user') === true);

  const list = (await (await h.admin$('GET', '/v1/groups/facilitators')).json()) as {
    items: Array<{ userId: string; name: string }>;
  };
  expect(list.items).toContainEqual({ userId: lead, name: 'Nadia' });
  expect(list.items.map((i) => i.userId)).not.toContain(plain);

  const needsLead = (await (await h.admin$('POST', '/v1/groups', groupBody())).json()) as {
    id: string;
  };
  const optional = (await (
    await h.admin$('POST', '/v1/groups', groupBody({ minBand: 'MINIMAL', maxBand: 'MILD' }))
  ).json()) as { id: string };
  const put = (id: string, userId: string | null) =>
    h.admin$('PUT', `/v1/groups/${id}/facilitator`, { userId });

  const refused = await put(needsLead.id, plain);
  expect([refused.status, ((await refused.json()) as { code: string }).code]).toEqual([
    422,
    'group.not_a_facilitator',
  ]);
  expect((await put(needsLead.id, randomUUID())).status).toBe(422);
  const assigned = await put(needsLead.id, lead);
  expect(await assigned.json()).toMatchObject({
    hasFacilitator: true,
    facilitatorName: 'Nadia',
    version: 2,
  });
  await put(optional.id, lead);

  await h.setRoles(lead, ['user'], 12);
  await waitFor(async () => (await h.events(needsLead.id)).length === 3);
  const released = (await h.events(needsLead.id)).at(-1)!;
  expect(released.data).toMatchObject({ facilitatorId: null });
  expect(typeof released.data.facilitatorMissingSince).toBe('string');
  expect(released.version).toBe(3);
  await waitFor(async () => (await h.events(optional.id)).length === 3);
  expect((await h.events(optional.id)).at(-1)!.data).toMatchObject({
    facilitatorId: null,
    facilitatorMissingSince: null,
  });
  const view = (await (
    await h.call(['user'], 'GET', `/v1/groups/${needsLead.id}`)
  ).json()) as object;
  expect(view).toMatchObject({ hasFacilitator: false, facilitatorName: null });
  const cleared = await put(needsLead.id, null);
  expect(cleared.status).toBe(200);
  expect((await h.events(needsLead.id)).at(-1)!.data.facilitatorMissingSince).not.toBeNull();
});

test('suspending a facilitator vacates their group and a restore clears the flag', async () => {
  const lead = user();
  await h.register(lead, 'Sana Roy', 10);
  await h.setRoles(lead, ['user', 'facilitator'], 11);
  await waitFor(async () => (await row(lead))?.roles.includes('facilitator') === true);
  const g = (await (await h.admin$('POST', '/v1/groups', groupBody())).json()) as { id: string };
  await h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: lead });
  const flag = async () =>
    (
      await h.db.$queryRawUnsafe<Array<{ s: boolean }>>(
        'select suspended as s from user_directory where user_id = $1',
        lead,
      )
    )[0]?.s;
  await h.setSuspended(lead, true, 20);
  await waitFor(async () => (await h.events(g.id)).at(-1)?.data['facilitatorId'] === null);
  expect(await flag()).toBe(true);
  await h.setSuspended(lead, false, 21);
  await waitFor(async () => (await flag()) === false);
});

test('assigning checks the role under the facilitator lock, so a concurrent role loss wins', async () => {
  const lead = user();
  await h.register(lead, 'Late Role', 10);
  await h.setRoles(lead, ['user', 'facilitator'], 11);
  await waitFor(async () => (await row(lead))?.roles.includes('facilitator') === true);
  const g = (await (await h.admin$('POST', '/v1/groups', groupBody())).json()) as { id: string };

  let pending!: Promise<Response>;
  await h.db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(
      `select pg_advisory_xact_lock(hashtextextended('groups:' || $1, 0))`,
      lead,
    );
    pending = h.admin$('PUT', `/v1/groups/${g.id}/facilitator`, { userId: lead });
    await new Promise((r) => setTimeout(r, 500));
    await tx.$executeRawUnsafe(
      `update user_directory set roles = '{user}' where user_id = $1`,
      lead,
    );
  });
  const res = await pending;
  expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([
    422,
    'group.not_a_facilitator',
  ]);
  expect((await h.events(g.id)).length).toBe(1);
});
