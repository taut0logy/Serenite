import { ResearchConsentChanged, UserCreated, UserDeleted } from '@serenite/contracts';
import { createLogger } from '@serenite/service-kit';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { runExport } from '../../src/export-run.js';
import { startAnalytics, waitFor, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startAnalytics('analytics_export');
});
afterAll(async () => h.stop());
beforeEach(async () => {
  await h.reset();
  await h.db.$executeRawUnsafe('truncate export_log');
});

const RANGE = ['--from', '2026-03-01', '--to', '2026-03-31'];
const T = '2026-03-01T20:30:00.000Z';

async function addMember(pid: string, consented: boolean | null): Promise<void> {
  await h.db.$executeRawUnsafe(`insert into member values ($1, '2026-03-01')`, pid);
  if (consented !== null) {
    await h.db.$executeRawUnsafe(`insert into consent values ($1, $2, 1)`, pid, consented);
  }
  await h.db.$executeRawUnsafe(
    `insert into assessment_fact values ($1, $2, '2026-03-02', 'MILD', '2026-04-01')`,
    `key-${pid}`,
    pid,
  );
  await h.db.$executeRawUnsafe(
    `insert into membership_fact (pid, group_id, joined_day, version) values ($1, 'group-raw', '2026-03-03', 1)`,
    pid,
  );
  await h.db.$executeRawUnsafe(
    `insert into attendance_fact values ($1, $2, 'group-raw', 'participant', '2026-03-04')`,
    pid,
    `occ-${pid}`,
  );
}

async function addOutOfRange(pid: string): Promise<void> {
  await h.db.$executeRawUnsafe(`insert into member values ($1, '2026-06-01')`, pid);
  await h.db.$executeRawUnsafe(`insert into consent values ($1, true, 1)`, pid);
  await h.db.$executeRawUnsafe(
    `insert into assessment_fact values ($1, $2, '2026-06-02', 'MILD', '2026-07-01')`,
    `key-${pid}`,
    pid,
  );
}

async function run(args = RANGE) {
  const out: string[] = [];
  const err: string[] = [];
  const logs: string[] = [];
  const log = createLogger({
    service: 'export',
    level: 'info',
    destination: { write: (s: string) => void logs.push(s) },
  });
  const code = await runExport(args, h.db, {
    write: (l) => out.push(l),
    err: (l) => err.push(l),
    log,
  });
  return { code, out, err, logs };
}

test('exit: a member without research consent, one who withdrew and one deleted are absent; consenting members are present', async () => {
  for (const n of [1, 2, 3, 4, 5]) await addMember(`pid-yes-${n}`, true);
  await addMember('pid-never', null);
  await addMember('pid-withdrew', false);
  const gone = h.pseudo.user('user-gone');
  await h.send(UserCreated, {
    subject: 'user-gone',
    aggregateVersion: 1,
    data: { userId: 'user-gone', createdAt: T },
  });
  await h.send(ResearchConsentChanged, {
    subject: 'user-gone',
    aggregateVersion: 1,
    data: { userId: 'user-gone', consented: true, changedAt: T },
  });
  await waitFor(async () => (await h.count('consent', 'pid = $1', gone)) === 1);
  await h.send(UserDeleted, {
    subject: 'user-gone',
    aggregateVersion: 1,
    data: { userId: 'user-gone' },
  });
  await waitFor(async () => (await h.count('purged_user', 'pid = $1', gone)) === 1);
  const { code, out } = await run();
  expect(code).toBe(0);
  const [header, ...members] = out.map((l) => JSON.parse(l) as Record<string, unknown>);
  expect(header).toMatchObject({ kind: 'header', members: 5, minCell: 5, from: '2026-03-01' });
  expect(members).toHaveLength(5);
  expect(members[0]).toMatchObject({
    signupWeek: '2026-W09',
    assessments: [{ day: '2026-03-02', band: 'MILD' }],
    attendance: [{ day: '2026-03-04' }],
  });
});

test('export ids and group keys differ from stored pids and group ids and differ between two runs', async () => {
  for (const n of [1, 2, 3, 4, 5]) await addMember(`pid-yes-${n}`, true);
  const first = (await run()).out.join('\n');
  const second = (await run()).out.join('\n');
  expect(first).not.toContain('pid-yes');
  expect(first).not.toContain('group-raw');
  const ids = (s: string) => s.match(/"(?:id|group)":"[^"]+"/g)!.sort();
  expect(ids(first)).not.toEqual(ids(second));
});

test('fewer than 5 consenting members with facts in range writes no member line and exits with export.too_small', async () => {
  for (const n of [1, 2, 3, 4]) await addMember(`pid-yes-${n}`, true);
  for (const n of [1, 2, 3]) await addOutOfRange(`pid-late-${n}`);
  const { code, out, err } = await run();
  expect(code).toBe(3);
  expect(out).toEqual([]);
  expect(err).toEqual(['export.too_small']);
  expect(await h.count('export_log')).toBe(0);
  await addMember('pid-yes-5', true);
  const ok = await run();
  expect(ok.out).toHaveLength(6);
  expect(ok.out.join('')).not.toContain('2026-W2');
});

test('bad arguments exit with 2', async () => {
  expect((await run(['--from', '2026-03-31', '--to', '2026-03-01'])).code).toBe(2);
  expect((await run(['--from', '2020-01-01', '--to', '2026-03-01'])).code).toBe(2);
  expect((await run(['--from', '2026-03-01', '--to'])).code).toBe(2);
  expect((await run(['--to', '2026-03-31', '2026-03-01'])).code).toBe(2);
  expect((await run(['--from', '2023-03-01', '--to', '2026-03-02'])).code).toBe(2);
});

test('each run writes one export_log row and one log line without ids', async () => {
  for (const n of [1, 2, 3, 4, 5]) await addMember(`pid-yes-${n}`, true);
  const { logs } = await run();
  expect(await h.count('export_log', 'members = 5')).toBe(1);
  expect(logs).toHaveLength(1);
  expect(logs[0]).not.toContain('pid-yes');
  expect(logs[0]).not.toContain('group-raw');
  await run();
  expect(await h.count('export_log')).toBe(2);
});
