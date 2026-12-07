import { randomUUID } from 'node:crypto';
import { MembershipJoined, UserDeleted, UserRegistered } from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startNotify, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startNotify('notify_int_purge');
}, 60_000);
afterAll(async () => {
  await h?.stop();
});

const rows = (table: string, col: string, id: string) =>
  h.count(`select count(*) as n from ${table} where ${col} = $1`, id);
const purged = (u: string) =>
  h.count(
    "select count(*) as n from kit.outbox_event where subject = $1 and type = 'notify.user.purged.v1'",
    u,
  );

test('user deleted purges every notify row for that user and the email log for that address; purged event once', async () => {
  const [u, keep, g] = [randomUUID(), randomUUID(), randomUUID()];
  const email = `${u}@example.com`;
  const at = new Date().toISOString();
  await h.publish(UserRegistered, u, 1, { userId: u, name: 'U', email });
  await h.publish(UserRegistered, keep, 1, {
    userId: keep,
    name: 'K',
    email: `${keep}@example.com`,
  });
  await h.publish(MembershipJoined, g, 1, {
    groupId: g,
    userId: u,
    joinedAt: at,
    assessmentId: 'a',
    assessmentCompletedAt: at,
  });
  await waitFor(async () => (await rows('recipient', 'user_id', keep)) === 1);
  await waitFor(async () => (await rows('recipient', 'user_id', u)) === 1);
  await waitFor(async () => (await rows('group_member', 'user_id', u)) === 1);

  const note = (user: string) =>
    h.db.notification.create({
      data: {
        userId: user,
        kind: 'support_reply',
        ref: {},
        dedupeKey: randomUUID(),
        tasks: { create: [{ channel: 'email' }] },
      },
    });
  await note(u);
  await note(keep);
  await h.db.preference.create({ data: { userId: u, categories: {} } });
  await h.db.pushDevice.create({
    data: { userId: u, endpoint: `https://x.test/${u}`, p256dh: 'p', auth: 'a' },
  });
  await h.db.supportState.create({
    data: { memberId: u, threadId: randomUUID(), status: 'open', version: 1 },
  });
  await h.db.emailDelivery.create({
    data: { eventId: randomUUID(), template: 'verify-email', to: email, status: 'sent' },
  });
  await h.db.$executeRawUnsafe(
    `insert into kit.outbox_event (id, type, subject, envelope) values ($1::uuid, 'notify.notification.created.v1', $2, '{}'::jsonb)`,
    randomUUID(),
    u,
  );

  await h.publish(UserDeleted, u, 2, { userId: u });
  await waitFor(async () => (await purged(u)) === 1);
  for (const [table, col] of [
    ['recipient', 'user_id'],
    ['preference', 'user_id'],
    ['push_device', 'user_id'],
    ['notification', 'user_id'],
    ['group_member', 'user_id'],
    ['support_state', 'member_id'],
  ] as const) {
    expect(await rows(table, col, u), table).toBe(0);
  }
  expect(await h.count('select count(*) as n from delivery_task')).toBe(1);
  expect(await h.count('select count(*) as n from email_delivery where "to" = $1', email)).toBe(0);
  expect(await rows('kit.outbox_event', 'subject', u)).toBe(1);
  expect(await rows('recipient', 'user_id', keep)).toBe(1);
  expect(await rows('notification', 'user_id', keep)).toBe(1);

  await h.publish(UserDeleted, u, 3, { userId: u });
  await h.publish(UserDeleted, keep, 2, { userId: keep });
  await waitFor(async () => (await purged(keep)) === 1);
  await h.publish(UserRegistered, u, 9, { userId: u, name: 'U', email });
  await h.publish(UserRegistered, randomUUID(), 1, {
    userId: 'x',
    name: 'x',
    email: 'x@example.com',
  });
  await waitFor(async () => (await rows('recipient', 'user_id', 'x')) === 1);
  expect(await rows('recipient', 'user_id', u)).toBe(0);
  expect(await purged(u)).toBe(1);
});
