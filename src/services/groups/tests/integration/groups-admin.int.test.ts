import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { groupBody, startGroups, type Harness } from './harness.js';
import { createGroupStore } from '../../src/infrastructure/prisma-group-store.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_admin');
});
afterAll(async () => {
  await h.stop();
});

const create = async (over: Record<string, unknown> = {}) => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ name: `g-${randomUUID()}`, ...over }),
  );
  expect(res.status).toBe(201);
  return (await res.json()) as { id: string; version: number };
};
const code = async (res: Response) => ((await res.json()) as { code: string }).code;

test('admin creates, edits, archives a group; each change enqueues group.changed with version+1', async () => {
  const g = await create({ tags: ['a', 'b'] });
  expect(g).toMatchObject({
    version: 1,
    memberCount: 0,
    hasFacilitator: false,
    isMember: false,
    isFacilitator: false,
  });

  const patched = await h.admin$('PATCH', `/v1/groups/${g.id}`, {
    expectedVersion: 1,
    name: 'Renamed',
    capacity: 10,
    maxBand: 'SEVERE',
  });
  expect(await patched.json()).toMatchObject({ name: 'Renamed', capacity: 10, version: 2 });
  expect((await h.admin$('DELETE', `/v1/groups/${g.id}`)).status).toBe(204);

  const events = await h.events(g.id);
  expect(events.map((e) => [e.type, e.version])).toEqual([
    ['groups.group.changed.v1', 1],
    ['groups.group.changed.v1', 2],
    ['groups.group.changed.v1', 3],
  ]);
  expect(events[1]!.data).toMatchObject({ status: 'active', capacity: 10, maxBand: 'SEVERE' });
  expect(events[2]!.data).toMatchObject({ status: 'archived' });
  expect((await h.admin$('DELETE', `/v1/groups/${g.id}`)).status).toBe(404);
});

test('non-admin gets 403 auth.forbidden on create, patch, archive, facilitator, facilitators list', async () => {
  const g = await create();
  const id = `/v1/groups/${g.id}`;
  const attempts: Array<[string, string, unknown?]> = [
    ['POST', '/v1/groups', groupBody()],
    ['PATCH', id, { expectedVersion: 1, name: 'x' }],
    ['DELETE', id],
    ['PUT', `${id}/facilitator`, { userId: null }],
    ['GET', '/v1/groups/facilitators'],
  ];
  for (const [method, path, body] of attempts) {
    for (const roles of [['user'], ['user', 'facilitator']]) {
      const res = await h.call(roles, method, path, body);
      expect([res.status, await code(res)]).toEqual([403, 'auth.forbidden']);
    }
  }
  const anon = await fetch(`${h.base}/v1/groups`);
  expect(anon.status).toBe(401);
  expect((await h.call(['user'], 'GET', id)).status).toBe(200);
});

test('stale expectedVersion is 409 group.version_conflict', async () => {
  const g = await create();
  const patch = (expectedVersion: number) =>
    h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion, name: 'n' });
  expect((await patch(1)).status).toBe(200);
  const stale = await patch(1);
  expect([stale.status, await code(stale)]).toEqual([409, 'group.version_conflict']);
});

test('hostile bodies: seed missing a domain or outside -4..4, maxBand below minBand, capacity 2 or 13, 6 tags', async () => {
  const partial = { ...groupBody().seed, depression: undefined };
  const bad: Array<Record<string, unknown>> = [
    { seed: partial },
    { seed: { ...groupBody().seed, depression: 4.5 } },
    { seed: { ...groupBody().seed, extra: 1 } },
    { minBand: 'MODERATE', maxBand: 'MILD' },
    { capacity: 2 },
    { capacity: 13 },
    { tags: ['1', '2', '3', '4', '5', '6'] },
    { tags: ['x'.repeat(25)] },
    { name: '' },
    { description: 'd'.repeat(501) },
  ];
  for (const over of bad) {
    expect((await h.admin$('POST', '/v1/groups', groupBody(over))).status).toBe(400);
  }
  const g = await create();
  expect(
    (await h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion: 1, minBand: 'SEVERE' }))
      .status,
  ).toBe(400);
  const scheduled = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({
      schedule: {
        cadence: 'weekly',
        weekday: 1,
        time: '10:00',
        durationMinutes: 60,
        timezone: 'Mars/Olympus',
        anchorDate: '2026-01-05',
      },
    }),
  );
  expect([scheduled.status, await code(scheduled)]).toEqual([422, 'group.invalid_schedule']);
  expect((await h.admin$('GET', '/v1/groups?ids=nope')).status).toBe(400);
  expect((await h.admin$('GET', '/v1/groups?cursor=nope')).status).toBe(400);
});

test('archived group is 404 for detail and absent from the list; ids filter returns only active known ids', async () => {
  const tag = randomUUID();
  const [a, b, c] = [
    await create({ name: `${tag}-a` }),
    await create({ name: `${tag}-b` }),
    await create({ name: `${tag}-c` }),
  ];
  await h.admin$('DELETE', `/v1/groups/${b.id}`);
  expect((await h.call(['user'], 'GET', `/v1/groups/${b.id}`)).status).toBe(404);
  expect((await h.call(['user'], 'GET', `/v1/groups/${randomUUID()}`)).status).toBe(404);

  const ids = [a.id, b.id, c.id, randomUUID()].join(',');
  const filtered = (await (await h.call(['user'], 'GET', `/v1/groups?ids=${ids}`)).json()) as {
    items: Array<{ id: string }>;
  };
  expect(filtered.items.map((i) => i.id)).toEqual([a.id, c.id]);

  const first = (await (await h.call(['user'], 'GET', `/v1/groups?ids=${ids}&limit=1`)).json()) as {
    items: Array<{ id: string }>;
    nextCursor: string;
  };
  expect(first.items.map((i) => i.id)).toEqual([a.id]);
  const second = (await (
    await h.call(['user'], 'GET', `/v1/groups?ids=${ids}&limit=1&cursor=${first.nextCursor}`)
  ).json()) as { items: Array<{ id: string }>; nextCursor: string | null };
  expect([second.items.map((i) => i.id), second.nextCursor]).toEqual([[c.id], null]);
});

test('JWKS on the internal port lists one public key with the kid and no d', async () => {
  const { keys } = (await (await fetch(`${h.internalBase}/.well-known/jwks.json`)).json()) as {
    keys: Array<Record<string, unknown>>;
  };
  expect(keys).toHaveLength(1);
  expect(keys[0]).toMatchObject({ kty: 'OKP', crv: 'Ed25519', alg: 'EdDSA', use: 'sig' });
  expect(typeof keys[0]!.kid).toBe('string');
  expect(keys[0]).not.toHaveProperty('d');
});

test('patch ignores unknown keys, rejects capacity 2, and a patch with no changes keeps the version', async () => {
  const g = await create();
  const patch = (body: Record<string, unknown>) => h.admin$('PATCH', `/v1/groups/${g.id}`, body);
  expect((await patch({ expectedVersion: 1, capacity: 2 })).status).toBe(400);

  const noop = await patch({ expectedVersion: 1, status: 'archived', facilitatorId: 'x' });
  expect(await noop.json()).toMatchObject({ version: 1, hasFacilitator: false });
  expect((await h.events(g.id)).length).toBe(1);

  const named = await patch({
    expectedVersion: 1,
    name: 'Kept',
    status: 'archived',
    facilitatorId: 'x',
  });
  expect(await named.json()).toMatchObject({ name: 'Kept', version: 2, hasFacilitator: false });
  expect((await h.call(['user'], 'GET', `/v1/groups/${g.id}`)).status).toBe(200);
  expect((await h.events(g.id)).length).toBe(2);
});

test('create, edit and archive each leave one audit entry and demand an Idempotency-Key', async () => {
  const noKey = await fetch(`${h.base}/v1/groups`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await h.token('adm', ['admin'])}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(groupBody()),
  });
  expect([noKey.status, await code(noKey)]).toEqual([400, 'idempotency.key_required']);
  const g = await create();
  await h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion: 1, name: 'Renamed' });
  await h.admin$('DELETE', `/v1/groups/${g.id}`);
  const found = await h.audits(g.id);
  expect(found.map((a) => a.data['action'])).toEqual([
    'group.created',
    'group.updated',
    'group.archived',
  ]);
  expect(found[0]!.data).toMatchObject({ actorRole: 'admin', targetType: 'group', targetId: g.id });
});

test('facilitators list needs a token; archive builds its event from the locked row', async () => {
  expect((await fetch(`${h.base}/v1/groups/facilitators`)).status).toBe(401);
  const g = await create();
  await h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion: 1, name: 'Latest' });
  let seen: { name: string; version: number } | undefined;
  const store = createGroupStore(h.db);
  expect(await store.archive(g.id, new Date(), (locked) => ((seen = locked), []))).toBe(true);
  expect(seen).toMatchObject({ name: 'Latest', version: 2 });
  expect(await store.archive(g.id, new Date(), () => [])).toBe(false);
});

test('a band edit records or clears the missing-lead time', async () => {
  const g = await create({ minBand: 'MILD', maxBand: 'MILD' });
  const missing = async () =>
    (
      await h.db.$queryRawUnsafe<Array<{ at: Date | null }>>(
        'select facilitator_missing_since as at from support_group where id = $1::uuid',
        g.id,
      )
    )[0]!.at;
  expect(await missing()).toBeNull();
  const raised = await h.admin$('PATCH', `/v1/groups/${g.id}`, {
    expectedVersion: 1,
    maxBand: 'SEVERE',
  });
  expect(raised.status).toBe(200);
  const since = await missing();
  expect(since).not.toBeNull();
  await h.admin$('PATCH', `/v1/groups/${g.id}`, { expectedVersion: 2, maxBand: 'MILD' });
  expect(await missing()).toBeNull();
});
