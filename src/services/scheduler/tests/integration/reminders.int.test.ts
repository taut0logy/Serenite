import { setTimeout as sleep } from 'node:timers/promises';
import {
  AssessmentSummary,
  OccurrenceCancelled,
  OccurrenceRescheduled,
  OccurrenceScheduled,
  ReminderDue,
  SchedulerUserPurged,
  UserDeleted,
} from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { startScheduler, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startScheduler('scheduler_int_reminders');
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const MIN = 60_000;
const HOUR = 60 * MIN;
let n = 0;
const uid = (p: string) => `${p}-${Date.now()}-${n++}`;
const iso = (ms: number) => new Date(ms).toISOString();
const occ = (id: string, startsAt: number) => ({
  occurrenceId: id,
  groupId: `g-${id}`,
  startsAt: iso(startsAt),
  endsAt: iso(startsAt + HOUR),
});
const job = (key: string) =>
  h
    .rows<{ status: string; due_at: Date; version: bigint }>(
      'select status, due_at, version from job where key = $1',
      key,
    )
    .then((r) => r[0]);
const reminders = async (subject: string) =>
  (await h.events()).filter((e) => e.type === ReminderDue.type && e.subject === subject);
const scheduled = (id: string, startsAt: number, version = 1) =>
  h.send(OccurrenceScheduled, { subject: id, aggregateVersion: version, data: occ(id, startsAt) });
const summary = (userId: string, completedAt: number, dueAt: number) =>
  h.send(AssessmentSummary, {
    subject: userId,
    aggregateVersion: 1,
    data: {
      userId,
      assessmentId: uid('a'),
      completedAt: iso(completedAt),
      overallSeverity: 'MILD',
      riskFlag: false,
      riskEscalated: false,
      reassessDueAt: iso(dueAt),
    },
  });

test('exit: a replayed occurrence.scheduled event does not create a second reminder', async () => {
  const id = uid('o');
  const e = await scheduled(id, Date.now() + 15 * MIN + 1500);
  await h.resend(OccurrenceScheduled, e);
  await scheduled(id, Date.now() + 15 * MIN + 1500);
  await waitFor(async () => (await job(`session:15m:${id}`)) !== undefined);
  h.startRunners(2);
  await waitFor(async () => (await reminders(id)).length > 0);
  await sleep(1500);
  expect(await reminders(id)).toHaveLength(1);
});

test('exit: cancelling an occurrence cancels both reminders; nothing fires at their times', async () => {
  const id = uid('o');
  const startsAt = Date.now() + 24 * HOUR + 2500;
  await scheduled(id, startsAt);
  await waitFor(async () => (await job(`session:24h:${id}`)) !== undefined);
  await h.send(OccurrenceCancelled, {
    subject: id,
    aggregateVersion: 2,
    data: { occurrenceId: id, groupId: `g-${id}`, startsAt: iso(startsAt) },
  });
  await waitFor(async () => (await job(`session:24h:${id}`))?.status === 'cancelled');
  expect((await job(`session:15m:${id}`))?.status).toBe('cancelled');
  h.startRunners(1);
  await sleep(3500);
  expect(await reminders(id)).toHaveLength(0);
});

test('a cancel handled before the older scheduled event still wins', async () => {
  const id = uid('o');
  const startsAt = Date.now() + 24 * HOUR + 60 * MIN;
  await h.send(OccurrenceCancelled, {
    subject: id,
    aggregateVersion: 5,
    data: { occurrenceId: id, groupId: `g-${id}`, startsAt: iso(startsAt) },
  });
  await waitFor(async () => (await job(`session:15m:${id}`)) !== undefined);
  await scheduled(id, startsAt, 4);
  const marker = uid('o');
  await scheduled(marker, startsAt);
  await waitFor(async () => (await job(`session:15m:${marker}`)) !== undefined);
  expect((await job(`session:15m:${id}`))?.status).toBe('cancelled');
  expect((await job(`session:24h:${id}`))?.status).toBe('cancelled');
});

test('rescheduled to a later start after the 24h reminder fired re-arms it; the stale earlier event is ignored', async () => {
  const id = uid('o');
  await scheduled(id, Date.now() + 24 * HOUR + 1500, 1);
  await waitFor(async () => (await job(`session:24h:${id}`)) !== undefined);
  h.startRunners(1);
  await waitFor(async () => (await reminders(id)).length > 0);
  await waitFor(async () => (await job(`session:24h:${id}`))?.status === 'done');
  await h.stopRunners();
  const later = Date.now() + 72 * HOUR;
  const resched = (version: number, startsAt: number) =>
    h.send(OccurrenceRescheduled, {
      subject: id,
      aggregateVersion: version,
      data: occ(id, startsAt),
    });
  await resched(3, later);
  await waitFor(async () => (await job(`session:24h:${id}`))?.status === 'pending');
  await resched(2, Date.now() + 36 * HOUR);
  const marker = uid('o');
  await h.send(OccurrenceRescheduled, {
    subject: marker,
    aggregateVersion: 1,
    data: occ(marker, later),
  });
  await waitFor(async () => (await job(`session:15m:${marker}`)) !== undefined);
  const row = await job(`session:24h:${id}`);
  expect(row?.due_at.getTime()).toBe(later - 24 * HOUR);
  expect(Number(row?.version)).toBe(3);
  expect(await reminders(id)).toHaveLength(1);
});

test('the 15m job fires with kind session, offset 15m, occurrence, group and startsAt', async () => {
  const id = uid('o');
  const startsAt = Date.now() + 15 * MIN + 1500;
  await scheduled(id, startsAt);
  await waitFor(async () => (await job(`session:15m:${id}`)) !== undefined);
  h.startRunners(1);
  await waitFor(async () => (await reminders(id)).length > 0);
  const [event] = await reminders(id);
  expect(event).toMatchObject({
    aggregateVersion: 1,
    data: {
      kind: 'session',
      offset: '15m',
      occurrenceId: id,
      groupId: `g-${id}`,
      startsAt: iso(startsAt),
    },
  });
});

test('a newer summary moves the check-in job; an older replay does not', async () => {
  const userId = uid('u');
  const now = Date.now();
  await summary(userId, now - 2000, now + 14 * 24 * HOUR);
  await waitFor(async () => (await job(`reassess:${userId}`)) !== undefined);
  const moved = now + 7 * 24 * HOUR;
  await summary(userId, now, moved);
  await waitFor(async () => Number((await job(`reassess:${userId}`))?.version) === now);
  await summary(userId, now - 5000, now + 30 * 24 * HOUR);
  const marker = uid('u');
  await summary(marker, now, moved);
  await waitFor(async () => (await job(`reassess:${marker}`)) !== undefined);
  expect((await job(`reassess:${userId}`))?.due_at.getTime()).toBe(moved);
});

test('user deleted removes the check-in job and emits scheduler.user.purged.v1 once on replay', async () => {
  const userId = uid('u');
  const now = Date.now();
  await summary(userId, now, now + 7 * 24 * HOUR);
  await waitFor(async () => (await job(`reassess:${userId}`)) !== undefined);
  const e = await h.send(UserDeleted, { subject: userId, aggregateVersion: 1, data: { userId } });
  await h.resend(UserDeleted, e);
  await h.send(UserDeleted, { subject: userId, aggregateVersion: 1, data: { userId } });
  await waitFor(async () => (await job(`reassess:${userId}`)) === undefined);
  await summary(userId, now + 1000, now + 9 * 24 * HOUR);
  await waitFor(async () => (await h.events()).some((x) => x.type === SchedulerUserPurged.type));
  await sleep(1500);
  const purged = (await h.events()).filter(
    (x) => x.type === SchedulerUserPurged.type && x.subject === userId,
  );
  expect(purged).toHaveLength(1);
  expect(await job(`reassess:${userId}`)).toBeUndefined();
});
