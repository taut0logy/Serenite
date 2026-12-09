import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { runRollup } from '../../src/application/run-rollup.js';
import { createFactStore } from '../../src/infrastructure/prisma-fact-store.js';
import { createRollupStore } from '../../src/infrastructure/prisma-rollup-store.js';
import { startAnalytics, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_rollup');
});
afterAll(async () => h.stop());
beforeEach(async () => h.reset());

const NOW = '2026-06-30T12:00:00Z';
type Store = ReturnType<typeof createFactStore>;
const facts = <T>(fn: (s: Store) => Promise<T>): Promise<T> =>
  h.db.$transaction((tx) => fn(createFactStore(tx)));
const pass = (now = NOW): Promise<void> =>
  runRollup(
    {
      store: createRollupStore(h.db),
      lookbackDays: 60,
      onFamilyFailed: (_, err) => {
        throw err;
      },
      onSuccess: () => undefined,
    },
    new Date(now),
  );
const metric = async (day: string, name: string): Promise<Record<string, number>> => {
  const rows = await h.rows<{ dim: string; value: bigint }>(
    'select dim, value from daily_metric where day = $1::date and metric = $2',
    day,
    name,
  );
  return Object.fromEntries(rows.map((r) => [r.dim, Number(r.value)]));
};
const assess = (pid: string, key: string, day: string, band: string, due: string) =>
  facts((s) => s.assessment({ key, pid, completedDay: day, band, dueDay: due }));
const join = (pid: string, groupId: string, day: string, policy = 'direct', left?: string) =>
  facts(async (s) => {
    await s.membershipJoined({
      pid,
      groupId,
      joinedDay: day,
      placement: policy,
      policyVersion: 'v1',
      version: 1,
    });
    if (left) await s.membershipLeft({ pid, groupId, leftDay: left, reason: 'left', version: 2 });
  });

test('signups, first and repeat assessments and band mix count per day', async () => {
  await facts(async (s) => {
    await s.member({ pid: 'p1', signupDay: '2026-06-10' });
    await s.member({ pid: 'p2', signupDay: '2026-06-10' });
    await s.member({ pid: 'p3', signupDay: '2026-06-11' });
  });
  const far = '2026-09-01';
  await assess('p1', 'a1', '2026-06-10', 'MODERATE', far);
  await assess('p2', 'a2', '2026-06-10', 'MODERATE', far);
  await assess('p1', 'a3', '2026-06-20', 'MILD', far);
  await pass();
  expect(await metric('2026-06-10', 'signups')).toEqual({ '': 2 });
  expect(await metric('2026-06-10', 'assessments')).toEqual({ first: 2 });
  expect(await metric('2026-06-20', 'assessments')).toEqual({ repeat: 1 });
  expect(await metric('2026-06-10', 'band_mix')).toEqual({ MODERATE: 2 });
  expect(await metric('2026-06-20', 'band_mix')).toEqual({ MILD: 1 });
});

test('reassess_due counts on_time only for a completion within 7 days after the due day and only for days at least 7 days old', async () => {
  const far = '2026-09-01';
  await assess('p1', 'a1', '2026-06-01', 'MILD', '2026-06-15');
  await assess('p1', 'a1b', '2026-06-22', 'MILD', far);
  await assess('p2', 'a2', '2026-06-01', 'MILD', '2026-06-15');
  await assess('p3', 'a3', '2026-05-20', 'MILD', '2026-06-17');
  await assess('p3', 'a3b', '2026-06-25', 'MILD', far);
  await assess('p4', 'a4', '2026-06-20', 'MILD', '2026-06-25');
  await pass();
  expect(await metric('2026-06-15', 'reassess_due')).toEqual({ due: 2, on_time: 1 });
  expect(await metric('2026-06-17', 'reassess_due')).toEqual({ due: 1 });
  expect(await metric('2026-06-25', 'reassess_due')).toEqual({});
});

test('group_fill at end of day counts active groups, members, capacity and groups under 3', async () => {
  await facts(async (s) => {
    const g = (groupId: string, status: string, capacity: number, version: number, day: string) =>
      s.group({ groupId, status, capacity, version, day });
    await g('g1', 'active', 8, 1, '2026-06-01');
    await g('g2', 'active', 6, 1, '2026-06-02');
    await g('g3', 'active', 9, 1, '2026-06-01');
    await g('g3', 'closed', 9, 2, '2026-06-05');
  });
  for (const p of ['p1', 'p2', 'p3']) await join(p, 'g1', '2026-06-01');
  await join('p4', 'g1', '2026-06-05', 'direct', '2026-06-08');
  await join('p5', 'g2', '2026-06-02');
  await join('p6', 'g3', '2026-06-02');
  await pass();
  expect(await metric('2026-06-01', 'group_fill')).toEqual({
    groups: 2,
    members: 3,
    capacity: 17,
    below_floor: 1,
  });
  expect(await metric('2026-06-06', 'group_fill')).toEqual({
    groups: 2,
    members: 5,
    capacity: 14,
    below_floor: 1,
  });
  expect(await metric('2026-06-10', 'group_fill')).toEqual({
    groups: 2,
    members: 4,
    capacity: 14,
    below_floor: 1,
  });
});

test('diary writers count distinct users per day', async () => {
  await facts(async (s) => {
    await s.diaryDay({ pid: 'p1', day: '2026-06-10' });
    await s.diaryDay({ pid: 'p1', day: '2026-06-10' });
    await s.diaryDay({ pid: 'p2', day: '2026-06-10' });
    await s.diaryDay({ pid: 'p1', day: '2026-06-11' });
  });
  await pass();
  expect(await metric('2026-06-10', 'diary_writers')).toEqual({ '': 2 });
  expect(await metric('2026-06-11', 'diary_writers')).toEqual({ '': 1 });
});

test('companion risk counts flags per level per day', async () => {
  await facts(async (s) => {
    await s.companionRisk({ key: 'e1', pid: 'p1', level: 2, day: '2026-06-10' });
    await s.companionRisk({ key: 'e2', pid: 'p1', level: 2, day: '2026-06-10' });
    await s.companionRisk({ key: 'e3', pid: 'p2', level: 3, day: '2026-06-10' });
  });
  await pass();
  expect(await metric('2026-06-10', 'companion_risk')).toEqual({ '2': 2, '3': 1 });
});

test('attendance: held occurrences, expected members at start and distinct attendees', async () => {
  await join('p1', 'g1', '2026-06-01');
  await join('p2', 'g1', '2026-06-01');
  await join('p3', 'g1', '2026-06-01', 'rematch');
  await join('p4', 'g1', '2026-06-01', 'direct', '2026-06-08');
  await facts(async (s) => {
    await s.occurrence({
      occurrenceId: 'o3',
      groupId: 'g1',
      startsAt: '2026-06-10T18:00:00Z',
      status: 'scheduled',
      version: 1,
    });
    await s.meeting({
      occurrenceId: 'o1',
      groupId: 'g1',
      at: '2026-06-10T18:00:00Z',
      phase: 'started',
    });
    for (const [pid, role] of [
      ['p1', 'participant'],
      ['p2', 'participant'],
      ['p9', 'facilitator'],
    ] as const) {
      await s.attendance({ pid, occurrenceId: 'o1', groupId: 'g1', role, day: '2026-06-10' });
    }
  });
  await pass();
  expect(await metric('2026-06-10', 'attendance')).toEqual({ held: 1, expected: 3, attended: 2 });
  expect(await metric('2026-06-10', 'policy_attendance')).toEqual({
    'v1:direct:expected': 2,
    'v1:rematch:expected': 1,
    'v1:direct:attended': 2,
  });
});

test('retention 28d and 56d appear only after that time has passed; policy splits use version:placement', async () => {
  await join('p1', 'g1', '2026-06-01');
  await join('p2', 'g1', '2026-06-01', 'rematch', '2026-06-20');
  await join('p3', 'g1', '2026-05-02');
  await pass();
  expect(await metric('2026-06-01', 'retention')).toEqual({ joined: 2, active_28d: 1 });
  expect(await metric('2026-05-02', 'retention')).toEqual({
    joined: 1,
    active_28d: 1,
    active_56d: 1,
  });
  expect(await metric('2026-06-01', 'policy_retention')).toEqual({
    'v1:direct:joined': 1,
    'v1:rematch:joined': 1,
    'v1:direct:active_28d': 1,
  });
});

test('a second rollup pass gives the same rows; a purged member disappears from days inside the window only', async () => {
  await facts(async (s) => {
    await s.member({ pid: 'p1', signupDay: '2026-06-10' });
    await s.member({ pid: 'p2', signupDay: '2026-06-10' });
    await s.member({ pid: 'p1', signupDay: '2026-06-10' });
    await s.member({ pid: 'p3', signupDay: '2026-06-12' });
  });
  await h.db.$executeRawUnsafe(
    "insert into daily_metric (day, metric, dim, value) values ('2026-01-01', 'signups', '', 9)",
  );
  const all = () =>
    h.rows('select day::text, metric, dim, value::int from daily_metric order by 1, 2, 3');
  await pass();
  const first = await all();
  await pass();
  expect(await all()).toEqual(first);
  await facts((s) => s.purge('p3', []));
  await facts((s) => s.purge('p1', []));
  await pass();
  expect(await metric('2026-06-10', 'signups')).toEqual({ '': 1 });
  expect(await metric('2026-06-12', 'signups')).toEqual({});
  expect(await metric('2026-01-01', 'signups')).toEqual({ '': 9 });
});
