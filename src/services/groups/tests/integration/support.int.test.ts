import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startGroups, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startGroups('groups_int_support');
});
afterAll(async () => {
  await h.stop();
});

const user = () => `user-${randomUUID()}`;
const processed = async (id: string) =>
  (await h.count('select count(*) as n from kit.processed_event where event_id = $1::uuid', id)) >
  0;
const T0 = Date.parse('2030-01-01T00:00:00Z');
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();

type Thread = {
  id: string;
  status: string;
  responderName: string | null;
  lastResponderMessageAt: string | null;
  messages: Array<{ text: string; from: string; mine: boolean; id: string }>;
};
const mine = async (u: string): Promise<Thread | null> =>
  (
    (await (await h.call(['user'], 'GET', '/v1/groups/support/me', undefined, u)).json()) as {
      thread: Thread | null;
    }
  ).thread;
const opened = async (u: string, minutes = 0): Promise<string> => {
  await h.escalate(u, at(minutes));
  await waitFor(async () => (await mine(u)) !== null);
  return (await mine(u))!.id;
};
const as = (u: string, roles: string[], method: string, path: string, body?: unknown) =>
  h.call(roles, method, `/v1/groups/support${path}`, body, u);
const kinds = async (u: string, type: string) => (await h.events(u)).filter((e) => e.type === type);

test('risk.escalated opens one thread; a second escalation does not duplicate; closed reopens with one opened event', async () => {
  const [u, r] = [user(), user()];
  const id = await opened(u);
  const again = await h.escalate(u, at(5));
  await waitFor(() => processed(again.id));
  expect(await h.count('select count(*) as n from support_thread where member_id = $1', u)).toBe(1);
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(1);

  expect((await as(r, ['responder'], 'POST', `/threads/${id}/claim`)).status).toBe(200);
  await as(r, ['responder'], 'POST', `/threads/${id}/close`);
  const stale = await h.escalate(u, at(-60));
  await waitFor(() => processed(stale.id));
  expect((await mine(u))!.status).toBe('closed');

  await h.escalate(u, at(10));
  await waitFor(async () => (await mine(u))!.status === 'open');
  expect((await mine(u))!.responderName).toBeNull();
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(2);
});

test('another user gets 404 for the thread; a plain user gets 403 on the queue', async () => {
  const [u, other] = [user(), user()];
  const id = await opened(u);
  const read = await as(other, ['user'], 'GET', `/threads/${id}`);
  expect(read.status).toBe(404);
  expect(((await read.json()) as { code: string }).code).toBe('support.not_found');
  expect(
    (await as(other, ['user'], 'POST', `/threads/${id}/messages`, { text: 'hi' })).status,
  ).toBe(404);
  expect((await as(other, ['user'], 'GET', '/threads')).status).toBe(403);
  expect((await as(other, ['user'], 'POST', `/threads/${id}/claim`)).status).toBe(403);
  expect(await mine(other)).toBeNull();
  expect((await as(u, ['user'], 'GET', `/threads/${id}`)).status).toBe(200);
  const queue = (await (await as(user(), ['responder'], 'GET', '/threads')).json()) as {
    items: Array<{ id: string; status: string }>;
  };
  expect(queue.items.some((t) => t.id === id && t.status === 'open')).toBe(true);
});

test('two responders claim at once: one 200, one 409 support.already_claimed, one claimed event', async () => {
  const [u, a, b] = [user(), user(), user()];
  const id = await opened(u);
  const res = await Promise.all(
    [a, b].map((r) => as(r, ['responder'], 'POST', `/threads/${id}/claim`)),
  );
  expect(res.map((x) => x.status).sort()).toEqual([200, 409]);
  const lost = res.find((x) => x.status === 409)!;
  expect(((await lost.json()) as { code: string }).code).toBe('support.already_claimed');
  expect(await kinds(u, 'groups.support.claimed.v1')).toHaveLength(1);
});

test('member posts while open; responder must hold to post; close by non-holder is 403; posting to closed is 409', async () => {
  const [u, a, b] = [user(), user(), user()];
  const id = await opened(u);
  expect(
    (await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: '  hello  ' })).status,
  ).toBe(201);
  expect(
    (await as(a, ['responder'], 'POST', `/threads/${id}/messages`, { text: 'early' })).status,
  ).toBe(403);
  await as(a, ['responder'], 'POST', `/threads/${id}/claim`);
  expect(
    (await as(b, ['responder'], 'POST', `/threads/${id}/messages`, { text: 'no' })).status,
  ).toBe(403);
  expect(
    (await as(a, ['responder'], 'POST', `/threads/${id}/messages`, { text: 'here' })).status,
  ).toBe(201);
  const view = (await mine(u))!;
  expect(view.messages.map((m) => [m.text, m.from, m.mine])).toEqual([
    ['hello', 'member', true],
    ['here', 'responder', false],
  ]);
  expect(view.lastResponderMessageAt).not.toBeNull();
  const tail = await as(u, ['user'], 'GET', `/me?after=${view.messages[0]!.id}`);
  expect(((await tail.json()) as { thread: Thread }).thread.messages.map((m) => m.text)).toEqual([
    'here',
  ]);

  const refused = await as(b, ['responder'], 'POST', `/threads/${id}/close`);
  expect(refused.status).toBe(403);
  expect(((await refused.json()) as { code: string }).code).toBe('support.not_holder');
  expect((await as(u, ['user'], 'POST', `/threads/${id}/close`)).status).toBe(403);
  expect((await as(a, ['responder'], 'POST', `/threads/${id}/close`)).status).toBe(200);
  const closed = await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: 'late' });
  expect(closed.status).toBe(409);
  expect(((await closed.json()) as { code: string }).code).toBe('support.closed');
  expect(
    (await as(a, ['responder'], 'POST', `/threads/${id}/messages`, { text: 'late' })).status,
  ).toBe(409);
});

test('same Idempotency-Key does not post twice; empty and 2001-char text rejected', async () => {
  const u = user();
  const id = await opened(u);
  const key = { 'idempotency-key': randomUUID() };
  const send = (body: unknown, headers = {}) =>
    h.call(['user'], 'POST', `/v1/groups/support/threads/${id}/messages`, body, u, headers);
  const [first, second] = [await send({ text: 'once' }, key), await send({ text: 'once' }, key)];
  expect(first.status).toBe(201);
  expect(await second.json()).toEqual(await first.json());
  expect((await mine(u))!.messages).toHaveLength(1);
  for (const text of ['', '   ', 'x'.repeat(2001)]) {
    expect((await send({ text })).status).toBe(400);
  }
  expect((await send({ text: 'x'.repeat(2000) })).status).toBe(201);
  expect((await send({ text: 'ok', senderId: 'someone' })).status).toBe(400);
});

test('a sender is rate limited', async () => {
  const u = user();
  const id = await opened(u);
  const codes: number[] = [];
  for (let i = 0; i < 21; i++) {
    codes.push(
      (await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: `m${i}` })).status,
    );
  }
  expect(codes.filter((c) => c === 201)).toHaveLength(20);
  expect(codes.at(-1)).toBe(429);
});

test('message text never appears in logs, problem detail or any outbox envelope', async () => {
  const [u, r] = [user(), user()];
  const id = await opened(u);
  const secret = `secret-${randomUUID()}`;
  await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: secret });
  await as(r, ['responder'], 'POST', `/threads/${id}/claim`);
  await as(r, ['responder'], 'POST', `/threads/${id}/messages`, { text: `${secret} reply` });
  const bad = await as(u, ['user'], 'POST', `/threads/${id}/messages`, {
    text: secret.repeat(200),
  });
  await as(r, ['responder'], 'POST', `/threads/${id}/close`);
  const late = await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: secret });
  expect(await bad.text()).not.toContain(secret);
  expect(await late.text()).not.toContain(secret);
  expect(h.logs.join('')).not.toContain(secret);
  const stored = await h.db.$queryRawUnsafe<Array<{ t: string }>>(
    `select envelope::text as t from kit.outbox_event where subject = $1
     union all select body::text from kit.idempotency_key where body is not null`,
    u,
  );
  expect(stored.length).toBeGreaterThan(2);
  expect(stored.some((row) => row.t.includes(secret))).toBe(false);
  expect(await kinds(u, 'groups.support.message.v1')).toHaveLength(2);
});

test('purge: member thread gone; deleted responder messages show from former and their claim returns to open', async () => {
  const [member, other, resp] = [user(), user(), user()];
  const [mid, oid] = [await opened(member), await opened(other)];
  await as(resp, ['responder'], 'POST', `/threads/${mid}/claim`);
  await as(resp, ['responder'], 'POST', `/threads/${mid}/messages`, { text: 'from the team' });
  await as(other, ['user'], 'POST', `/threads/${oid}/messages`, { text: 'mine' });
  await as(resp, ['responder'], 'POST', `/threads/${oid}/claim`);
  await as(resp, ['responder'], 'POST', `/threads/${oid}/messages`, { text: 'to other' });

  await h.remove(resp);
  await waitFor(async () => (await mine(other))!.status === 'open');
  expect((await mine(member))!.status).toBe('open');
  expect((await mine(other))!.messages.map((m) => [m.text, m.from])).toEqual([
    ['mine', 'member'],
    ['to other', 'former'],
  ]);
  expect(
    await h.count('select count(*) as n from support_thread where claimed_by = $1', resp),
  ).toBe(0);

  await h.remove(member);
  await waitFor(async () => (await mine(member)) === null);
  expect(
    await h.count('select count(*) as n from support_message where thread_id = $1::uuid', mid),
  ).toBe(0);
  expect((await h.events(member)).map((e) => e.type)).toEqual(['groups.user.purged.v1']);
  const late = await h.escalate(member, at(100));
  await waitFor(() => processed(late.id));
  expect(await mine(member)).toBeNull();
});
