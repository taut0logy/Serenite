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
const T0 = Date.now() - 24 * 3_600_000;
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();

type Thread = {
  id: string;
  status: string;
  responderName: string | null;
  lastResponderMessageAt: string | null;
  heldByMe?: boolean;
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
type QueueItem = { id: string; status: string };
const walk = async (viewer: string, limit = 100): Promise<QueueItem[]> => {
  const out: QueueItem[] = [];
  for (let cursor = ''; ;) {
    const res = await as(viewer, ['responder'], 'GET', `/threads?limit=${limit}&cursor=${cursor}`);
    const page = (await res.json()) as { items: QueueItem[]; nextCursor: string | null };
    out.push(...page.items);
    if (!page.nextCursor) return out;
    cursor = page.nextCursor;
  }
};
const kinds = async (u: string, type: string) => (await h.events(u)).filter((e) => e.type === type);

test('risk.escalated opens one thread; a second escalation does not duplicate; closed reopens with one opened event', async () => {
  const [u, r] = [user(), user()];
  const id = await opened(u);
  const again = await h.escalate(u, at(5));
  await waitFor(() => processed(again.id));
  expect(await h.count('select count(*) as n from support_thread where member_id = $1', u)).toBe(1);
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(2);

  expect((await as(r, ['responder'], 'POST', `/threads/${id}/claim`)).status).toBe(200);
  await as(r, ['responder'], 'POST', `/threads/${id}/close`);
  const stale = await h.escalate(u, at(-60));
  await waitFor(() => processed(stale.id));
  expect((await mine(u))!.status).toBe('closed');

  await h.escalate(u, at(10));
  await waitFor(async () => (await mine(u))!.status === 'open');
  expect((await mine(u))!.responderName).toBeNull();
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(3);
});

test('R25: every escalation on an open thread emits support.opened with a higher version', async () => {
  const u = user();
  await opened(u, 0);
  const again = await h.escalate(u, at(1));
  await waitFor(() => processed(again.id));
  const third = await h.escalate(u, at(2));
  await waitFor(() => processed(third.id));
  const versions = (await kinds(u, 'groups.support.opened.v1')).map((e) => e.version);
  expect(versions).toHaveLength(3);
  expect(versions[1]).toBeGreaterThan(versions[0]!);
  expect(versions[2]).toBeGreaterThan(versions[1]!);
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
  expect((await walk(user())).some((t) => t.id === id && t.status === 'open')).toBe(true);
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
  const held = async (who: string) =>
    ((await (await as(who, ['responder'], 'GET', `/threads/${id}`)).json()) as Thread).heldByMe;
  expect([view.heldByMe, await held(a), await held(b)]).toEqual([false, true, false]);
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
  const limited = await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: 'again' });
  expect(limited.headers.get('retry-after')).toBe('60');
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
  expect(h.logs.length).toBeGreaterThan(0);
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

  const replay = await h.remove(resp);
  await waitFor(() => processed(replay.id));
  expect(
    await h.count('select count(*) as n from support_thread where member_id = $1', member),
  ).toBe(0);
  expect((await mine(other))!.messages.map((m) => m.from)).toEqual(['member', 'former']);
  expect((await h.events(member)).map((e) => e.type)).toEqual(['groups.user.purged.v1']);
});

test('concurrent posts under a frozen clock get distinct rising stamps; a cursor never skips or repeats', async () => {
  const u = user();
  const id = await opened(u);
  h.setNow(new Date());
  try {
    const sent = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: `m${i}` }),
      ),
    );
    expect(sent.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
  } finally {
    h.setNow(null);
  }
  const rows = await h.db.$queryRawUnsafe<Array<{ id: string; at: Date }>>(
    'select id, created_at as at from support_message where thread_id = $1::uuid order by created_at',
    id,
  );
  expect(new Set(rows.map((r) => r.at.getTime())).size).toBe(5);
  const seen: string[] = [];
  let cursor = '';
  for (let i = 0; i < 5; i++) {
    const res = await as(u, ['user'], 'GET', `/me${cursor && `?after=${cursor}`}`);
    const messages = ((await res.json()) as { thread: Thread }).thread.messages;
    seen.push(...messages.slice(0, 1).map((m) => m.id));
    cursor = messages[0]!.id;
  }
  expect(seen).toEqual(rows.map((r) => r.id));
});

test('messages sharing a stamp are polled in id order without repeats', async () => {
  const u = user();
  const id = await opened(u);
  const stamp = new Date();
  const ids = [randomUUID(), randomUUID(), randomUUID()].sort();
  for (const m of ids) {
    await h.db.$executeRawUnsafe(
      "insert into support_message (id, thread_id, sender_id, text, created_at) values ($1::uuid, $2::uuid, $3, 'x', $4)",
      m,
      id,
      u,
      stamp,
    );
  }
  const res = await as(u, ['user'], 'GET', `/me?after=${ids[0]}`);
  expect(((await res.json()) as { thread: Thread }).thread.messages.map((m) => m.id)).toEqual(
    ids.slice(1),
  );
});

test('an escalation while claimed reopens the thread when the holder closes it', async () => {
  const [u, r] = [user(), user()];
  const id = await opened(u);
  await as(r, ['responder'], 'POST', `/threads/${id}/claim`);
  const during = await h.escalate(u, new Date().toISOString());
  await waitFor(() => processed(during.id));
  expect((await mine(u))!.status).toBe('claimed');
  const opens = await kinds(u, 'groups.support.opened.v1');
  expect(opens).toHaveLength(2);
  expect(opens[1]!.version).toBeGreaterThan(opens[0]!.version);
  const closed = (await (
    await as(r, ['responder'], 'POST', `/threads/${id}/close`)
  ).json()) as Thread;
  expect(closed.status).toBe('open');
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(3);
  await as(r, ['responder'], 'POST', `/threads/${id}/claim`);
  expect(await kinds(u, 'groups.support.closed.v1')).toHaveLength(0);
  expect(
    ((await (await as(r, ['responder'], 'POST', `/threads/${id}/close`)).json()) as Thread).status,
  ).toBe('closed');
  expect(await kinds(u, 'groups.support.closed.v1')).toHaveLength(1);
});

test('closing a claimed thread with no later escalation emits support.closed once', async () => {
  const [u, r] = [user(), user()];
  const id = await opened(u);
  await as(r, ['responder'], 'POST', `/threads/${id}/claim`);
  for (let i = 0; i < 2; i++) await as(r, ['responder'], 'POST', `/threads/${id}/close`);
  expect(await kinds(u, 'groups.support.closed.v1')).toHaveLength(1);
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(1);
});

test('release: the holder or an admin returns a claimed thread to the queue; others cannot', async () => {
  const [u, a, b, boss] = [user(), user(), user(), user()];
  const id = await opened(u);
  const code = async (res: Response) => ((await res.json()) as { code: string }).code;
  const release = (who: string, roles: string[]) =>
    as(who, roles, 'POST', `/threads/${id}/release`);
  expect(await code(await release(a, ['responder']))).toBe('support.not_claimed');
  await as(a, ['responder'], 'POST', `/threads/${id}/claim`);
  expect(await code(await release(b, ['responder']))).toBe('support.not_holder');
  expect((await release(u, ['user'])).status).toBe(403);
  expect(((await (await release(a, ['responder'])).json()) as Thread).status).toBe('open');
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(2);
  await as(b, ['responder'], 'POST', `/threads/${id}/claim`);
  expect((await release(boss, ['admin'])).status).toBe(200);
  expect((await mine(u))!.status).toBe('open');
});

test('a holder who loses the responder role releases their threads', async () => {
  const [u, r] = [user(), user()];
  await h.register(r, 'Rita Das', 1);
  await h.setRoles(r, ['user', 'responder'], 2);
  await waitFor(
    async () =>
      (await h.count(
        "select count(*) as n from user_directory where user_id = $1 and 'responder' = any(roles)",
        r,
      )) === 1,
  );
  const id = await opened(u);
  await as(r, ['responder'], 'POST', `/threads/${id}/claim`);
  await h.setRoles(r, ['user'], 3);
  await waitFor(async () => (await mine(u))!.status === 'open');
  expect((await mine(u))!.responderName).toBeNull();
  expect(await kinds(u, 'groups.support.opened.v1')).toHaveLength(2);
});

test('the queue pages by cursor, open before claimed, oldest first, without repeats', async () => {
  const members = [user(), user(), user(), user()];
  const ids: string[] = [];
  for (const [i, m] of members.entries()) ids.push(await opened(m, i));
  await as(user(), ['responder'], 'POST', `/threads/${ids[0]}/claim`);
  const viewer = user();
  const all = await walk(viewer, 2);
  expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  expect(all.map((t) => t.status === 'claimed').join('')).toMatch(/^(false)*(true)*$/);
  expect(all.map((t) => t.id)).toEqual((await walk(viewer, 100)).map((t) => t.id));
  for (const id of ids) expect(all.some((t) => t.id === id)).toBe(true);
  expect(all.findIndex((t) => t.id === ids[1])).toBeLessThan(all.findIndex((t) => t.id === ids[3]));
  expect((await as(viewer, ['responder'], 'GET', '/threads?cursor=bad')).status).toBe(400);
});

test('staff cannot claim, close or release their own thread', async () => {
  const s = user();
  const id = await opened(s);
  for (const [path, roles] of [
    ['claim', ['responder']],
    ['close', ['responder']],
    ['release', ['admin']],
  ] as const) {
    const res = await as(s, [...roles], 'POST', `/threads/${id}/${path}`);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe('support.own_thread');
  }
  expect((await mine(s))!.status).toBe('open');
});

test('a NUL byte in the text is a 400 that does not echo it', async () => {
  const u = user();
  const id = await opened(u);
  const res = await as(u, ['user'], 'POST', `/threads/${id}/messages`, { text: 'bad\u0000text' });
  expect(res.status).toBe(400);
  expect(await res.text()).not.toContain('bad');
});
