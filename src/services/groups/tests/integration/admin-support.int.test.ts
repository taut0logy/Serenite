import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startGroups, waitFor, type Harness } from './harness.js';
import { addUser, code } from './schedule-fixtures.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_admin_support');
});
afterAll(async () => {
  await h.stop();
});

const user = () => `user-${randomUUID()}`;
const audits = (subject: string) => h.audits(subject);
const threadOf = async (member: string): Promise<string> => {
  await waitFor(
    async () =>
      (await h.count('select count(*) as n from support_thread where member_id = $1', member)) > 0,
  );
  return (
    await h.db.$queryRawUnsafe<Array<{ id: string }>>(
      'select id from support_thread where member_id = $1',
      member,
    )
  )[0]!.id;
};
const responder = async () => {
  const r = user();
  await addUser(h, r, 'Rafi Hasan', ['user', 'responder']);
  return r;
};
const adminPath = (p: string) => `/v1/groups/admin/support${p}`;
const staff = (u: string, method: string, path: string) =>
  h.call(['responder'], method, `/v1/groups/support/threads${path}`, undefined, u);

test('health lists open threads with bands and words, never text or numbers', async () => {
  const [a, c] = [user(), user()];
  await h.escalate(a);
  await h.flag(c, 3);
  const [ta, tc] = [await threadOf(a), await threadOf(c)];
  const res = await h.admin$('GET', adminPath('/health'));
  const body = (await res.json()) as {
    open: Array<Record<string, unknown>>;
    unassigned: number;
  };
  expect(body.unassigned).toBeGreaterThanOrEqual(2);
  expect(body.open.find((t) => t['id'] === ta)).toEqual({
    id: ta,
    ageBand: 'under_hour',
    assigned: false,
    reason: 'assessment',
  });
  expect(body.open.find((t) => t['id'] === tc)).toEqual({
    id: tc,
    ageBand: 'under_hour',
    assigned: false,
    reason: 'companion',
    levelWord: 'emergency',
  });
  expect(JSON.stringify(body)).not.toMatch(/memberId|text|"level"/);
  for (const roles of [['responder'], ['facilitator'], ['user']]) {
    expect((await h.call(roles, 'GET', adminPath('/health'))).status).toBe(403);
  }
});

test('a suspended responder releases claimed threads and cannot be assigned until restored', async () => {
  const [m, r] = [user(), await responder()];
  await h.escalate(m);
  const id = await threadOf(m);
  expect((await staff(r, 'POST', `/${id}/claim`)).status).toBe(200);
  await h.setSuspended(r, true, 5);
  await waitFor(
    async () => (await h.db.supportThread.findUniqueOrThrow({ where: { id } })).status === 'open',
  );
  const assign = () =>
    h.admin$('POST', adminPath(`/${id}/assign`), { responderId: r, reason: 'Covering the night' });
  const refused = await assign();
  expect([refused.status, await code(refused)]).toEqual([422, 'support.not_a_responder']);
  await h.setSuspended(r, false, 6);
  await waitFor(async () => (await assign()).status === 204);
});

test('an admin session without 2FA is refused on staff routes, a responder is not', async () => {
  const path = '/v1/groups/support/threads';
  const noOtp = await h.call(['admin'], 'GET', path, undefined, user(), {}, { amr: ['pwd'] });
  expect([noOtp.status, await code(noOtp)]).toEqual([403, 'auth.two_factor_required']);
  expect((await h.call(['admin'], 'GET', path)).status).toBe(200);
  expect((await h.call(['responder'], 'GET', path)).status).toBe(200);
});

test('assign claims or reassigns a thread, audits once, and refuses non-responders and closed threads', async () => {
  const [m, r1, r2] = [user(), await responder(), await responder()];
  await h.escalate(m);
  const id = await threadOf(m);
  const assign = (responderId: string) =>
    h.admin$('POST', adminPath(`/${id}/assign`), { responderId, reason: 'Covering the night' });

  const nobody = user();
  await addUser(h, nobody, 'Plain User');
  const bad = await assign(nobody);
  expect([bad.status, await code(bad)]).toEqual([422, 'support.not_a_responder']);
  expect((await assign(r1)).status).toBe(204);
  expect((await assign(r2)).status).toBe(204);
  const row = await h.db.supportThread.findUniqueOrThrow({ where: { id } });
  expect([row.status, row.claimedBy]).toEqual(['claimed', r2]);
  const found = (await audits(m)).filter((e) => e.data['action'] === 'support.assigned');
  expect(found).toHaveLength(2);
  expect(found[0]!.data).toMatchObject({
    actorRole: 'admin',
    targetType: 'thread',
    targetId: id,
    reason: 'Covering the night',
  });
  const kinds = (await h.events(m)).map((e) => e.type);
  expect(kinds.filter((t) => t === 'groups.support.claimed.v1')).toHaveLength(2);
  expect(kinds.filter((t) => t === 'groups.support.opened.v1')).toHaveLength(2);

  expect((await staff(r2, 'POST', `/${id}/close`)).status).toBe(200);
  const closed = await assign(r1);
  expect([closed.status, await code(closed)]).toEqual([409, 'support.closed']);
  const noReason = await h.admin$('POST', adminPath(`/${id}/assign`), { responderId: r1 });
  expect(noReason.status).toBe(400);
  expect(
    (
      await h.call(['responder'], 'POST', adminPath(`/${id}/assign`), {
        responderId: r1,
        reason: 'x',
      })
    ).status,
  ).toBe(403);
});

test('claim, release and close by a responder each audit exactly once as responder', async () => {
  const [m, r] = [user(), await responder()];
  await h.escalate(m);
  const id = await threadOf(m);
  expect((await staff(r, 'POST', `/${id}/claim`)).status).toBe(200);
  expect((await staff(r, 'POST', `/${id}/release`)).status).toBe(200);
  expect((await staff(r, 'POST', `/${id}/claim`)).status).toBe(200);
  expect((await staff(r, 'POST', `/${id}/close`)).status).toBe(200);
  const found = await audits(m);
  expect(found.map((e) => e.data['action'])).toEqual([
    'support.claimed',
    'support.released',
    'support.claimed',
    'support.closed',
  ]);
  expect(found.every((e) => e.data['actorRole'] === 'responder' && e.data['actorId'] === r)).toBe(
    true,
  );
});

test('assigning a responder to their own thread is support.own_thread', async () => {
  const r = await responder();
  await h.escalate(r);
  const id = await threadOf(r);
  const res = await h.admin$('POST', adminPath(`/${id}/assign`), { responderId: r, reason: 'x' });
  expect([res.status, await code(res)]).toEqual([403, 'support.own_thread']);
  expect(await audits(r)).toHaveLength(0);
});

test('a close that reopens on a late escalation is audited as support.reopened', async () => {
  const [m, r] = [user(), await responder()];
  await h.escalate(m);
  const id = await threadOf(m);
  expect((await staff(r, 'POST', `/${id}/claim`)).status).toBe(200);
  const later = await h.escalate(m, new Date(Date.now() + 60_000).toISOString());
  await waitFor(
    async () =>
      (await h.count(
        'select count(*) as n from kit.processed_event where event_id = $1::uuid',
        later.id,
      )) > 0,
  );
  expect((await staff(r, 'POST', `/${id}/close`)).status).toBe(200);
  expect((await audits(m)).map((e) => e.data['action'])).toEqual([
    'support.claimed',
    'support.reopened',
  ]);
});

test('a refused assignment leaves the previous holder in place', async () => {
  const [m, r, plain] = [user(), await responder(), user()];
  await addUser(h, plain, 'Plain User');
  await h.escalate(m);
  const id = await threadOf(m);
  expect((await staff(r, 'POST', `/${id}/claim`)).status).toBe(200);
  const before = (await h.events(m)).length;
  const res = await h.admin$('POST', adminPath(`/${id}/assign`), {
    responderId: plain,
    reason: 'x',
  });
  expect([res.status, await code(res)]).toEqual([422, 'support.not_a_responder']);
  const row = await h.db.supportThread.findUniqueOrThrow({ where: { id } });
  expect([row.status, row.claimedBy]).toEqual(['claimed', r]);
  expect((await h.events(m)).length).toBe(before);
});
