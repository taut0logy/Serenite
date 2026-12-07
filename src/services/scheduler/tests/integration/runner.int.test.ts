import { setTimeout as sleep } from 'node:timers/promises';
import { OccurrencesTick, RematchTick, ReminderDue } from '@serenite/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { ensureTicks } from '../../src/application/ensure-ticks.js';
import { nextDailyAt, type JobSpec } from '../../src/domain/job-plan.js';
import { DAILY_AT, startScheduler, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startScheduler('scheduler_int_runner');
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const DAY = 86_400_000;
const job = (over: Partial<JobSpec> & Pick<JobSpec, 'key' | 'kind'>): JobSpec => ({
  dueAt: new Date(Date.now() - 1000),
  payload: {},
  version: 1,
  status: 'pending',
  ...over,
});

test('a due job publishes exactly one event even with two runners polling the same table', async () => {
  const userId = `u-${Date.now()}`;
  await h.store.upsert(
    job({
      key: `reassess:${userId}`,
      kind: 'reassess',
      payload: { userId },
      dueAt: new Date(Date.now() + 700),
      version: 7,
    }),
  );
  h.startRunners(2);
  const mine = async () => (await h.events()).filter((e) => e.subject === userId);
  await waitFor(async () => (await mine()).length > 0);
  await sleep(1500);
  const sent = await mine();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    type: ReminderDue.type,
    aggregateVersion: 7,
    data: { kind: 'reassess', userId },
  });
  const [row] = await h.rows<{ status: string }>(
    'select status from job where key = $1',
    `reassess:${userId}`,
  );
  expect(row!.status).toBe('done');
});

test('scheduler: a job whose fire throws reports fireFailed with its kind and is expired', async () => {
  const userId = `u-${Date.now()}`;
  await h.store.upsert(
    job({ key: 'session:15m:bad', kind: 'session_15m', dueAt: new Date(Date.now() - 5000) }),
  );
  await h.store.upsert(job({ key: `reassess:${userId}`, kind: 'reassess', payload: { userId } }));
  h.startRunners(1);
  await waitFor(async () => (await h.events()).some((e) => e.subject === userId));
  const [bad] = await h.rows<{ status: string }>(
    "select status from job where key = 'session:15m:bad'",
  );
  expect(bad!.status).toBe('expired');
  expect(h.failures).toEqual(['session_15m']);
});

test('a tick job overdue by three days fires once and re-arms to the next slot', async () => {
  await h.store.upsert(
    job({ key: 'tick:rematch', kind: 'tick_rematch', dueAt: new Date(Date.now() - 3 * DAY) }),
  );
  const before = (await h.events()).filter((e) => e.type === RematchTick.type).length;
  h.startRunners(2);
  await waitFor(
    async () => (await h.events()).filter((e) => e.type === RematchTick.type).length > before,
  );
  await sleep(1500);
  const ticks = (await h.events()).filter((e) => e.type === RematchTick.type);
  expect(ticks).toHaveLength(before + 1);
  expect(ticks.at(-1)).toMatchObject({ subject: 'tick' });
  const [row] = await h.rows<{ status: string; due_at: Date }>(
    "select status, due_at from job where key = 'tick:rematch'",
  );
  expect(row!.status).toBe('pending');
  expect(row!.due_at.getTime()).toBe(nextDailyAt(new Date(), DAILY_AT).getTime());
});

test('boot inserts both tick jobs once; a second boot changes nothing', async () => {
  const deps = { store: h.store, at: DAILY_AT };
  await ensureTicks(deps, new Date('2026-12-07T10:00:00Z'));
  const first = await h.rows<{ key: string; due_at: Date; updated_at: Date }>(
    'select key, due_at, updated_at from job order by key',
  );
  await ensureTicks(deps, new Date('2026-12-09T10:00:00Z'));
  const second = await h.rows('select key, due_at, updated_at from job order by key');
  expect(first.map((r) => r.key)).toEqual(['tick:occurrences', 'tick:rematch']);
  expect(first[0]!.due_at).toEqual(new Date('2026-12-08T03:00:00Z'));
  expect(second).toEqual(first);
  expect(OccurrencesTick.type).toBe('scheduler.tick.occurrences.v1');
});

test('internal /internal/jobs reports pending and overdue counts per kind', async () => {
  await h.store.upsert(job({ key: 'session:15m:o1', kind: 'session_15m' }));
  await h.store.upsert(
    job({ key: 'session:15m:o2', kind: 'session_15m', dueAt: new Date(Date.now() + DAY) }),
  );
  await h.store.upsert(job({ key: 'reassess:u1', kind: 'reassess', status: 'expired' }));
  const res = await fetch(`${h.internal}/internal/jobs`);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    tick_occurrences: { pending: 0, overdue: 0 },
    tick_rematch: { pending: 0, overdue: 0 },
    session_24h: { pending: 0, overdue: 0 },
    session_15m: { pending: 2, overdue: 1 },
    reassess: { pending: 0, overdue: 0 },
  });
});
