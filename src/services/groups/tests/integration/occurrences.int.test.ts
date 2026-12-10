import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { materializeOccurrences } from '../../src/application/materialize-occurrences.js';
import { groupBody, startGroups, waitFor, type Harness } from './harness.js';
import { addUser, joinGroup, code, makeGroup, occurrences, weekly } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_occ');
});
afterAll(async () => {
  await h.stop();
});

const rows = (groupId: string, where = 'true') =>
  h.count(`select count(*) as n from occurrence where group_id = $1::uuid and ${where}`, groupId);
const eventCount = (type: string, groupId: string) =>
  h.count(
    `select count(*) as n from kit.outbox_event where type = $1 and envelope->'data'->>'groupId' = $2`,
    type,
    groupId,
  );
const SCHEDULED = 'groups.occurrence.scheduled.v1';
const CANCELLED = 'groups.occurrence.cancelled.v1';
const put = (groupId: string, body: unknown, userId?: string, roles = ['admin']) =>
  h.call(roles, 'PUT', `/v1/groups/${groupId}/schedule`, body, userId);

test('create with schedule materialises 8 weeks once; repeated ticks add nothing and emit nothing', async () => {
  const g = await makeGroup(h);
  expect(await rows(g.id)).toBe(8);
  expect(await eventCount(SCHEDULED, g.id)).toBe(8);
  const view = (await (await h.admin$('GET', `/v1/groups/${g.id}`)).json()) as {
    nextOccurrence: { id: string } | null;
    schedule: { cadence: string } | null;
  };
  expect(view.schedule?.cadence).toBe('weekly');
  expect(view.nextOccurrence?.id).toBe((await occurrences(h, g.id))[0]!.id);

  const now = new Date();
  await materializeOccurrences(h.deps, now);
  await materializeOccurrences(h.deps, now, g.id);
  expect([await rows(g.id), await eventCount(SCHEDULED, g.id)]).toEqual([8, 8]);

  await h.db.$executeRawUnsafe('delete from occurrence where group_id = $1::uuid', g.id);
  await h.tick();
  await waitFor(async () => (await rows(g.id)) === 8);
});

test('cancel this, then tick: the cancelled slot is not recreated; move this keeps its slot', async () => {
  const g = await makeGroup(h);
  const [first, second] = await occurrences(h, g.id);
  const cancelled = await h.admin$('POST', `/v1/groups/occurrences/${first!.id}/cancel`);
  expect(await cancelled.json()).toMatchObject({ id: first!.id, status: 'cancelled' });
  const startsAt = new Date(Date.parse(second!.startsAt) + 3_600_000).toISOString();
  const endsAt = new Date(Date.parse(second!.endsAt) + 3_600_000).toISOString();
  const moved = await h.admin$('PATCH', `/v1/groups/occurrences/${second!.id}`, {
    startsAt,
    endsAt,
  });
  expect(await moved.json()).toMatchObject({ startsAt, endsAt });

  await materializeOccurrences(h.deps, new Date(), g.id);
  expect(await rows(g.id)).toBe(8);
  expect(await rows(g.id, "status = 'cancelled'")).toBe(1);
  expect(await eventCount(CANCELLED, g.id)).toBe(1);
  const types = (await h.events(second!.id)).map((e) => e.type);
  expect(types).toEqual([SCHEDULED, 'groups.occurrence.rescheduled.v1']);
  expect((await h.events(second!.id)).map((e) => e.version)).toEqual([1, 2]);
  const bad = await h.admin$('PATCH', `/v1/groups/occurrences/${second!.id}`, {
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 181 * 60_000).toISOString(),
  });
  expect(bad.status).toBe(400);
  const again = await h.admin$('POST', `/v1/groups/occurrences/${first!.id}/cancel`);
  expect([again.status, await code(again)]).toEqual([409, 'occurrence.cancelled']);
});

test('an admin override audits once, a facilitator edit does not, and 2FA is required', async () => {
  const g = await makeGroup(h);
  const lead = randomUUID();
  await h.db.$executeRawUnsafe(
    'update support_group set facilitator_id = $1 where id = $2::uuid',
    lead,
    g.id,
  );
  const [first, second, third] = await occurrences(h, g.id);
  const path = (id: string, tail = '') => `/v1/groups/occurrences/${id}${tail}`;
  const noOtp = await h.call(
    ['admin'],
    'POST',
    path(first!.id, '/cancel'),
    undefined,
    undefined,
    {},
    {
      amr: ['pwd'],
    },
  );
  expect([noOtp.status, await code(noOtp)]).toEqual([403, 'auth.forbidden']);
  expect((await h.admin$('POST', path(first!.id, '/cancel'))).status).toBe(200);
  const start = new Date(new Date(third!.startsAt).getTime() + 3600_000);
  const move = { startsAt: start.toISOString(), endsAt: new Date(+start + 3600_000).toISOString() };
  expect((await h.admin$('PATCH', path(second!.id), move)).status).toBe(200);
  const own = await h.call(['facilitator'], 'POST', path(third!.id, '/cancel'), undefined, lead);
  expect(own.status).toBe(200);
  const found = (await h.audits(g.id)).filter((a) => a.data['action'] !== 'group.created');
  expect(found.map((a) => [a.data['action'], a.data['targetId']])).toEqual([
    ['occurrence.cancelled', first!.id],
    ['occurrence.rescheduled', second!.id],
  ]);
});

test('following from a moved occurrence: earlier ones untouched, range regenerated, cancelled events for replaced rows', async () => {
  const g = await makeGroup(h);
  const list = await occurrences(h, g.id);
  const third = list[2]!;
  const startsAt = new Date(Date.parse(third.startsAt) + 3_600_000).toISOString();
  const endsAt = new Date(Date.parse(third.endsAt) + 3_600_000).toISOString();
  await h.admin$('PATCH', `/v1/groups/occurrences/${third.id}`, { startsAt, endsAt });

  const res = await put(g.id, { schedule: weekly({ time: '09:00' }), from: third.id });
  expect(res.status).toBe(200);
  expect(await rows(g.id, "rule_version = 1 and status = 'scheduled'")).toBe(2);
  expect(await rows(g.id, "rule_version = 1 and status = 'cancelled'")).toBe(6);
  expect(await eventCount(CANCELLED, g.id)).toBe(6);
  const fresh = await rows(g.id, "rule_version = 2 and status = 'scheduled'");
  expect(fresh).toBeGreaterThanOrEqual(5);
  expect(await rows(g.id, `rule_version = 2 and slot_at < '${third.startsAt}'`)).toBe(0);
  expect(await eventCount(SCHEDULED, g.id)).toBe(8 + fresh);
});

test('all from now and null from an occurrence end or replace the series; started occurrence edits are 409 occurrence.past', async () => {
  const g = await makeGroup(h);
  expect((await put(g.id, { schedule: weekly({ time: '08:00' }), from: 'now' })).status).toBe(200);
  expect(await rows(g.id, "rule_version = 1 and status = 'cancelled'")).toBe(8);
  expect(await rows(g.id, "rule_version = 2 and status = 'scheduled'")).toBeGreaterThanOrEqual(7);

  const list = (await occurrences(h, g.id)).filter((o) => o.status === 'scheduled');
  const view = (await (await put(g.id, { schedule: null, from: list[3]!.id })).json()) as {
    schedule: unknown;
    nextOccurrence: { id: string } | null;
  };
  expect(view.schedule).toBeNull();
  expect(view.nextOccurrence?.id).toBe(list[0]!.id);
  expect(await rows(g.id, "rule_version = 3 and status = 'scheduled'")).toBe(0);
  await materializeOccurrences(h.deps, new Date(), g.id);
  expect(await rows(g.id, 'rule_version = 3')).toBe(0);

  const past = randomUUID();
  await h.db.$executeRawUnsafe(
    `insert into occurrence (id, group_id, rule_version, slot_at, starts_at, ends_at)
     values ($1::uuid, $2::uuid, 0, now() - interval '1 hour', now() - interval '1 hour', now() + interval '1 hour')`,
    past,
    g.id,
  );
  const attempts = [
    h.admin$('PATCH', `/v1/groups/occurrences/${past}`, {
      startsAt: new Date(Date.now() + 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 7_200_000).toISOString(),
    }),
    h.admin$('POST', `/v1/groups/occurrences/${past}/cancel`),
    put(g.id, { schedule: weekly(), from: past }),
  ];
  for (const res of await Promise.all(attempts)) {
    expect([res.status, await code(res)]).toEqual([409, 'occurrence.past']);
  }
});

test('the group facilitator may edit; another facilitator and plain members get 403 auth.forbidden', async () => {
  const [a, b] = [await makeGroup(h), await makeGroup(h)];
  const [lead, other, member] = [randomUUID(), randomUUID(), randomUUID()];
  await addUser(h, lead, 'Lena Lead', ['user', 'facilitator']);
  await addUser(h, other, 'Omar Other', ['user', 'facilitator']);
  await h.admin$('PUT', `/v1/groups/${a.id}/facilitator`, { userId: lead });
  await h.admin$('PUT', `/v1/groups/${b.id}/facilitator`, { userId: other });
  const [occ] = await occurrences(h, a.id);
  const edits = (userId: string, roles: string[]) => [
    put(a.id, { schedule: null, from: 'now' }, userId, roles),
    h.call(
      roles,
      'PATCH',
      `/v1/groups/occurrences/${occ!.id}`,
      {
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 90_000_000).toISOString(),
      },
      userId,
    ),
    h.call(roles, 'POST', `/v1/groups/occurrences/${occ!.id}/cancel`, undefined, userId),
  ];
  for (const [userId, roles] of [
    [other, ['user', 'facilitator']],
    [member, ['user']],
  ] as const) {
    for (const res of await Promise.all(edits(userId, [...roles]))) {
      expect([res.status, await code(res)]).toEqual([403, 'auth.forbidden']);
    }
  }
  expect((await rows(a.id, "status = 'scheduled'")) > 0).toBe(true);
  const ok = await h.call(
    ['user', 'facilitator'],
    'POST',
    `/v1/groups/occurrences/${occ!.id}/cancel`,
    undefined,
    lead,
  );
  expect(ok.status).toBe(200);
});

test('listing: members, the facilitator and admins read; others 403; pages by cursor', async () => {
  const g = await makeGroup(h);
  const [member, stranger] = [randomUUID(), randomUUID()];
  await joinGroup(h, member, g.id);
  const path = `/v1/groups/${g.id}/occurrences`;
  expect((await h.call(['user'], 'GET', path, undefined, member)).status).toBe(200);
  const denied = await h.call(['user'], 'GET', path, undefined, stranger);
  expect([denied.status, await code(denied)]).toEqual([403, 'auth.forbidden']);
  const first = (await (await h.admin$('GET', `${path}?limit=3`)).json()) as {
    items: Array<{ id: string }>;
    nextCursor: string;
  };
  const second = (await (
    await h.admin$('GET', `${path}?limit=3&cursor=${first.nextCursor}`)
  ).json()) as { items: Array<{ id: string }> };
  const all = await occurrences(h, g.id);
  expect([...first.items, ...second.items].map((o) => o.id)).toEqual(
    all.slice(0, 6).map((o) => o.id),
  );
  expect((await h.admin$('GET', `${path}?cursor=nope`)).status).toBe(400);
});

test('archive cancels future occurrences; the tick ignores archived groups', async () => {
  const g = await makeGroup(h);
  expect((await h.admin$('DELETE', `/v1/groups/${g.id}`)).status).toBe(204);
  expect(await rows(g.id, "status = 'scheduled'")).toBe(0);
  expect(await eventCount(CANCELLED, g.id)).toBe(8);
  await materializeOccurrences(h.deps, new Date());
  expect(await rows(g.id)).toBe(8);
});

test('a schedule with an unknown time zone is 422 group.invalid_schedule', async () => {
  const res = await h.admin$(
    'POST',
    '/v1/groups',
    groupBody({ schedule: weekly({ timezone: 'Mars/Olympus' }) }),
  );
  expect([res.status, await code(res)]).toEqual([422, 'group.invalid_schedule']);
});

test('a facilitator schedule save answers with isFacilitator true', async () => {
  const g = await makeGroup(h);
  const facilitator = randomUUID();
  await h.db.$executeRawUnsafe(
    'update support_group set facilitator_id = $1 where id = $2::uuid',
    facilitator,
    g.id,
  );
  const res = await put(g.id, { schedule: weekly(), from: 'now' }, facilitator, ['facilitator']);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: g.id, isFacilitator: true });
});
