import { expect, test } from 'vitest';
import {
  decideUpsert,
  fireOutcome,
  nextDailyAt,
  sessionJobs,
  type Job,
  type JobSpec,
} from '../src/domain/job-plan.js';

const at = (s: string) => new Date(s);

test('nextDailyAt 03:00: at 02:59 is today 03:00; at 03:00 is tomorrow', () => {
  expect(nextDailyAt(at('2026-12-07T02:59:00Z'), '03:00')).toEqual(at('2026-12-07T03:00:00Z'));
  expect(nextDailyAt(at('2026-12-07T03:00:00Z'), '03:00')).toEqual(at('2026-12-08T03:00:00Z'));
  expect(nextDailyAt(at('2026-12-31T23:00:00Z'), '03:00')).toEqual(at('2027-01-01T03:00:00Z'));
});

test('sessionJobs: start in 2 h gives 24h expired and 15m pending; start in 10 min gives both expired', () => {
  const now = at('2026-12-07T10:00:00Z');
  const o = { occurrenceId: 'o1', groupId: 'g1' };
  const [h24, m15] = sessionJobs({ ...o, startsAt: at('2026-12-07T12:00:00Z') }, 3, now);
  expect([h24!.key, h24!.status, m15!.key, m15!.status]).toEqual([
    'session:24h:o1',
    'expired',
    'session:15m:o1',
    'pending',
  ]);
  expect(m15!.dueAt).toEqual(at('2026-12-07T11:45:00Z'));
  expect(
    sessionJobs({ ...o, startsAt: at('2026-12-07T10:10:00Z') }, 3, now).map((j) => j.status),
  ).toEqual(['expired', 'expired']);
});

const spec = (version: number): JobSpec => ({
  key: 'k',
  kind: 'reassess',
  dueAt: new Date(),
  payload: {},
  version,
  status: 'pending',
});

test('decideUpsert ignores equal or older versions and updates newer ones', () => {
  const existing = { version: 5, status: 'done' as const, dueAt: at('2026-12-07T10:00:00Z') };
  expect(decideUpsert(null, spec(1))).toBe('insert');
  expect(decideUpsert(existing, spec(4))).toBe('ignore');
  expect(decideUpsert(existing, spec(5))).toBe('ignore');
  expect(decideUpsert(existing, spec(6))).toBe('update');
  expect(decideUpsert({ ...existing, dueAt: new Date(0) }, spec(6))).toBe('update');
  expect(decideUpsert({ ...existing, dueAt: spec(6).dueAt }, spec(6))).toBe('ignore');
});

test('fireOutcome: a session job past its start expires with no event; a tick re-arms to the next slot', () => {
  const session: Job = {
    ...spec(1),
    kind: 'session_15m',
    payload: { occurrenceId: 'o1', groupId: 'g1', startsAt: '2026-12-07T10:00:00.000Z' },
    attempts: 0,
  };
  expect(fireOutcome(session, at('2026-12-07T10:00:01Z'), '03:00')).toEqual({
    status: 'expired',
    event: null,
  });
  expect(fireOutcome(session, at('2026-12-07T09:45:00Z'), '03:00').event).toMatchObject({
    kind: 'session',
    offset: '15m',
  });
  const tick: Job = { ...spec(1), kind: 'tick_rematch', attempts: 0 };
  expect(fireOutcome(tick, at('2026-12-07T05:00:00Z'), '03:00')).toEqual({
    status: 'done',
    event: 'tick_rematch',
    rearmAt: at('2026-12-08T03:00:00Z'),
  });
});
