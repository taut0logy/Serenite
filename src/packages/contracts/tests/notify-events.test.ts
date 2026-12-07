import { expect, test } from 'vitest';
import {
  EVENT_TYPE_RE,
  NOTIFICATION_KINDS,
  NotificationCreated,
  NotifyUserPurged,
  ReminderDue,
  SchedulerUserPurged,
  STREAMS,
  notificationPath,
} from '../src/index.js';

const at = '2026-12-07T10:00:00.000Z';

test('notification created and reminder due reject text, names or extra fields', () => {
  const created = { notificationId: 'n', userId: 'u', kind: 'support_reply', createdAt: at };
  const due = { kind: 'session', offset: '15m', occurrenceId: 'o', groupId: 'g', startsAt: at };
  expect(NotificationCreated.data.safeParse(created).success).toBe(true);
  expect(ReminderDue.data.safeParse(due).success).toBe(true);
  for (const extra of [{ text: 'hi' }, { name: 'Sam' }, { groupName: 'x' }]) {
    expect(NotificationCreated.data.safeParse({ ...created, ...extra }).success).toBe(false);
    expect(ReminderDue.data.safeParse({ ...due, ...extra }).success).toBe(false);
  }
  expect(NotificationCreated.data.safeParse({ ...created, kind: 'other' }).success).toBe(false);
});

test('reminder due is session with offset 24h|15m or reassess with a user, never both', () => {
  const session = { kind: 'session', occurrenceId: 'o', groupId: 'g', startsAt: at };
  const ok = (d: unknown) => ReminderDue.data.safeParse(d).success;
  expect(ok({ ...session, offset: '24h' })).toBe(true);
  expect(ok({ ...session, offset: '1h' })).toBe(false);
  expect(ok({ ...session })).toBe(false);
  expect(ok({ kind: 'reassess', userId: 'u', dueAt: at })).toBe(true);
  expect(ok({ kind: 'reassess', userId: 'u', dueAt: at, occurrenceId: 'o' })).toBe(false);
  expect(ok({ ...session, offset: '24h', userId: 'u' })).toBe(false);
});

test('notificationPath maps every kind; a missing id falls back to /notifications', () => {
  const ref = { groupId: 'g', occurrenceId: 'o', threadId: 't', proposalId: 'p' };
  const expected = {
    session_reminder_24h: '/groups/g',
    session_reminder_15m: '/groups/g/sessions/o',
    session_live: '/groups/g/sessions/o',
    reassess_due: '/assessment',
    support_request: '/support/queue/t',
    support_message: '/support/queue/t',
    support_claimed: '/support',
    support_reply: '/support',
    rematch_proposed: '/groups/mine',
  } as const;
  for (const kind of NOTIFICATION_KINDS) expect(notificationPath(kind, ref)).toBe(expected[kind]);
  for (const kind of ['session_reminder_24h', 'session_live', 'support_request'] as const) {
    expect(notificationPath(kind, {})).toBe('/notifications');
  }
});

test('new notify and scheduler events match EVENT_TYPE_RE and their stream', () => {
  for (const { type, service } of [
    NotificationCreated,
    NotifyUserPurged,
    ReminderDue,
    SchedulerUserPurged,
  ]) {
    expect(type).toMatch(EVENT_TYPE_RE);
    expect(STREAMS.find((s) => s.name === service.toUpperCase())?.subjects).toEqual([
      `${service}.>`,
    ]);
  }
});
