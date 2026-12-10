import { randomUUID } from 'node:crypto';
import { MeetingStarted, ReminderDue, SupportMessage, SupportOpened } from '@serenite/contracts';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { notifyHandlers } from '../../src/infrastructure/trigger-handlers.js';
import { startNotify, waitFor, type Harness } from './harness.js';

let h: Harness;
let unreached = 0;
const NOW = new Date('2026-12-07T23:00:00Z');
beforeAll(async () => {
  h = await startNotify('notify_int_triggers', {
    rows: notifyHandlers({
      clock: () => NOW,
      log: pino({ level: 'silent' }),
      signals: { delivery: () => undefined, escalationUnreached: () => void unreached++ },
    }),
  });
}, 60_000);
afterAll(async () => {
  await h?.stop();
});
beforeEach(async () => {
  await h.db.$executeRawUnsafe(
    'truncate recipient, preference, push_device, group_member, support_state, notification cascade',
  );
  await h.db.$executeRawUnsafe('truncate kit.outbox_event');
});

const id = () => randomUUID();
const after = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const HOUR = 3_600_000;
const at = () => NOW.toISOString();
const user = async (roles: string[] = ['user']) => {
  const userId = id();
  await h.db.recipient.create({ data: { userId, email: `${userId}@example.com`, roles } });
  return userId;
};
const member = (groupId: string, userId: string, role: 'member' | 'facilitator' = 'member') =>
  h.db.groupMember.create({ data: { groupId, userId, role, version: 1 } });
const rows = (kind: string) =>
  h.db.notification.findMany({ where: { kind }, include: { tasks: true } });
const created = (userId: string) =>
  h.count(
    "select count(*) as n from kit.outbox_event where type = 'notify.notification.created.v1' and subject = $1",
    userId,
  );
const session = (groupId: string, offset: '24h' | '15m', startsAt: string, occurrenceId: string) =>
  h.publish(ReminderDue, occurrenceId, 1, {
    kind: 'session',
    offset,
    occurrenceId,
    groupId,
    startsAt,
  });
const opened = (memberId: string, threadId = id(), version = 1) =>
  h.publish(SupportOpened, memberId, version, { threadId, memberId, openedAt: at() });

test('exit: support.opened creates a support_request for every responder and one created event each', async () => {
  const [r1, r2, plain, m] = [
    await user(['responder']),
    await user(['responder']),
    await user(),
    id(),
  ];
  await h.db.pushDevice.create({
    data: { userId: r1, endpoint: `https://x.test/${id()}`, p256dh: 'k', auth: 'a' },
  });
  const thread = id();
  await opened(m, thread);
  await waitFor(async () => (await rows('support_request')).length === 2);
  const got = await rows('support_request');
  expect(got.map((n) => n.userId).sort()).toEqual([r1, r2].sort());
  expect(got.map((n) => n.userId)).not.toContain(plain);
  expect(
    got
      .find((n) => n.userId === r1)!
      .tasks.map((t) => t.channel)
      .sort(),
  ).toEqual(['email', 'push']);
  expect(got[0]!.ref).toEqual({ threadId: thread });
  expect([await created(r1), await created(r2)]).toEqual([1, 1]);
});

test('support.opened with no responder alerts the admins', async () => {
  const [admin, other] = [await user(['admin']), await user()];
  await opened(id());
  await waitFor(async () => (await rows('support_request')).length === 1);
  expect((await rows('support_request'))[0]!.userId).toBe(admin);
  expect(other).not.toBe(admin);
});

test('support.opened skips suspended responders and falls back to the admins', async () => {
  const [responder, admin] = [await user(['responder']), await user(['admin'])];
  await h.db.recipient.update({ where: { userId: responder }, data: { suspended: true } });
  await opened(id());
  await waitFor(async () => (await rows('support_request')).length === 1);
  expect((await rows('support_request'))[0]!.userId).toBe(admin);
});

test('notify: support.opened with no responder and no admin reports escalationUnreached once', async () => {
  unreached = 0;
  await user();
  await opened(id());
  await waitFor(() => Promise.resolve(unreached > 0));
  expect(unreached).toBe(1);
  expect(await rows('support_request')).toHaveLength(0);
});

test('session 15m reminder reaches members and the facilitator but not a paused member or a member who left', async () => {
  const [g, occ] = [id(), id()];
  const [a, paused, left, fac] = [await user(), await user(), await user(), await user()];
  await member(g, a);
  await member(g, paused);
  await member(g, fac, 'facilitator');
  await h.db.groupMember.create({
    data: { groupId: g, userId: left, role: 'member', active: false, version: 2 },
  });
  await h.db.supportState.create({
    data: { memberId: paused, threadId: id(), status: 'open', version: 1 },
  });
  await session(g, '15m', after(10 * 60_000), occ);
  await waitFor(async () => (await rows('session_reminder_15m')).length === 2);
  const got = await rows('session_reminder_15m');
  expect(got.map((n) => n.userId).sort()).toEqual([a, fac].sort());
  expect(got.every((n) => n.tasks.every((t) => t.channel === 'push'))).toBe(true);
});

test('a redelivered reminder event creates no second row; a new startsAt creates a new row', async () => {
  const [g, occ] = [id(), id()];
  await member(g, await user());
  await session(g, '24h', after(24 * HOUR), occ);
  await waitFor(async () => (await rows('session_reminder_24h')).length === 1);
  await session(g, '24h', after(24 * HOUR), occ);
  await session(g, '24h', after(48 * HOUR), occ);
  await waitFor(async () => (await rows('session_reminder_24h')).length === 2);
  await session(g, '24h', after(48 * HOUR), occ);
  const last = id();
  await session(g, '24h', after(72 * HOUR), last);
  await waitFor(async () => (await rows('session_reminder_24h')).length === 3);
  expect(await rows('session_reminder_24h')).toHaveLength(3);
});

test('a reminder whose session already started, or a late live alert, creates nothing', async () => {
  const [g, occ] = [id(), id()];
  await member(g, await user());
  await session(g, '15m', after(-60_000), occ);
  await h.publish(MeetingStarted, occ, 1, {
    occurrenceId: occ,
    groupId: g,
    startedAt: after(-31 * 60_000),
  });
  await session(g, '24h', after(25 * HOUR), id());
  await waitFor(async () => (await rows('session_reminder_24h')).length === 1);
  expect(await rows('session_reminder_15m')).toHaveLength(0);
  expect(await rows('session_live')).toHaveLength(0);
});

test('meeting.started creates session_live for the group; member message alerts the holder only', async () => {
  const [g, occ, thread] = [id(), id(), id()];
  const [m, holder, other] = [await user(), await user(['responder']), await user(['responder'])];
  await member(g, m);
  await h.publish(MeetingStarted, occ, 1, { occurrenceId: occ, groupId: g, startedAt: at() });
  await waitFor(async () => (await rows('session_live')).length === 1);
  expect((await rows('session_live'))[0]!.userId).toBe(m);

  await h.db.supportState.create({
    data: { memberId: m, threadId: thread, status: 'claimed', holderId: holder, version: 1 },
  });
  await h.publish(SupportMessage, m, 1, {
    threadId: thread,
    memberId: m,
    messageId: id(),
    senderId: m,
    sentAt: at(),
  });
  await waitFor(async () => (await rows('support_message')).length === 1);
  expect((await rows('support_message'))[0]!.userId).toBe(holder);
  await h.publish(SupportMessage, m, 2, {
    threadId: thread,
    memberId: m,
    messageId: id(),
    senderId: holder,
    sentAt: at(),
  });
  await waitFor(async () => (await rows('support_reply')).length === 1);
  expect((await rows('support_reply'))[0]!.userId).toBe(m);
  expect(other).not.toBe(holder);
});

test('quiet hours: push task skipped, email task kept; staff push kept', async () => {
  const [g, occ] = [id(), id()];
  const [m, staff] = [await user(), await user(['responder'])];
  await member(g, m);
  const quiet = { quietStart: '22:00', quietEnd: '07:00', categories: {} };
  for (const userId of [m, staff]) {
    await h.db.pushDevice.create({
      data: { userId, endpoint: `https://x.test/${id()}`, p256dh: 'k', auth: 'a' },
    });
    await h.db.preference.create({ data: { userId, ...quiet } });
  }
  await session(g, '24h', after(24 * HOUR), occ);
  await opened(id());
  await waitFor(async () => (await rows('session_reminder_24h')).length === 1);
  await waitFor(async () => (await rows('support_request')).length === 1);
  expect((await rows('session_reminder_24h'))[0]!.tasks.map((t) => t.channel)).toEqual(['email']);
  expect((await rows('support_request'))[0]!.tasks.map((t) => t.channel).sort()).toEqual([
    'email',
    'push',
  ]);
});

test('created events carry ids and kind only', async () => {
  const [r, m] = [await user(['responder']), id()];
  await opened(m);
  await waitFor(async () => (await created(r)) === 1);
  const [row] = await h.db.$queryRawUnsafe<Array<{ envelope: { data: Record<string, string> } }>>(
    "select envelope from kit.outbox_event where type = 'notify.notification.created.v1'",
  );
  expect(Object.keys(row!.envelope.data).sort()).toEqual([
    'createdAt',
    'kind',
    'notificationId',
    'userId',
  ]);
  expect(row!.envelope.data['kind']).toBe('support_request');
});
