import { expect, test } from 'vitest';
import { BACKOFF_MS, dispatch } from '../src/application/dispatch.js';
import {
  MailError,
  type DeliveryLog,
  type DueTask,
  type PushResult,
  type TaskStore,
  type TaskUpdate,
} from '../src/application/ports.js';

const NOW = new Date('2026-12-07T10:00:00Z');
const MIN = 60_000;

const task = (over: Partial<DueTask> = {}): DueTask => ({
  id: 't1',
  channel: 'email',
  deviceId: null,
  attempts: 0,
  kind: 'session_reminder_24h',
  ref: { groupId: 'g1' },
  userId: 'u1',
  createdAt: new Date(NOW.getTime() - MIN),
  ...over,
});

function harness(
  t: DueTask,
  over: { mail?: () => Promise<unknown>; push?: PushResult; suspended?: boolean } = {},
) {
  const sent: string[] = [];
  const removed: string[] = [];
  let update: TaskUpdate | undefined;
  const deliveries: DeliveryLog = {
    isSuppressed: () => Promise.resolve(false),
    sentWithin: () => Promise.resolve(0),
    record: () => Promise.resolve(),
    suppress: () => Promise.resolve(),
  };
  const tasks: TaskStore = {
    async claimDue(_now, work) {
      update = await work(t, {
        deliveries,
        target: () =>
          Promise.resolve({
            email: 'a@x.test',
            name: 'Ana',
            locale: 'en',
            suspended: over.suspended ?? false,
          }),
        announcement: () => Promise.resolve(null),
        device: () => Promise.resolve({ id: 'd1', endpoint: 'https://e', p256dh: 'p', auth: 'a' }),
        removeDevice: (id) => Promise.resolve(void removed.push(id)),
        touchDevice: () => Promise.resolve(),
      });
      return true;
    },
    deleteOlder: () => Promise.resolve(),
  };
  const deps = {
    tasks,
    origin: 'https://serenite.test',
    signals: { delivery: () => undefined, escalationUnreached: () => undefined },
    mail: {
      send: async () => {
        sent.push('mail');
        await over.mail?.();
        return { messageId: 'm' };
      },
    },
    push: { send: () => Promise.resolve(over.push ?? 'sent') },
  };
  return { deps, sent, removed, update: () => update };
}

test('dispatch: a task past its lifetime expires without sending', async () => {
  const h = harness(task({ createdAt: new Date(NOW.getTime() - 13 * 60 * MIN) }));
  await dispatch(h.deps, NOW);
  expect(h.update()).toEqual({ status: 'expired' });
  expect(h.sent).toEqual([]);
});

test('dispatch: a retry backs off 30 s, 2 min, 10 min, 1 h then fails', async () => {
  const fail = () => Promise.reject(new MailError('smtp down', false));
  const seen: unknown[] = [];
  for (let attempts = 0; attempts <= BACKOFF_MS.length; attempts++) {
    const h = harness(task({ attempts }), { mail: fail });
    await dispatch(h.deps, NOW);
    seen.push(h.update());
  }
  expect(
    seen.slice(0, 4).map((u) => (u as { nextAt: Date }).nextAt.getTime() - NOW.getTime()),
  ).toEqual([30_000, 120_000, 600_000, 3_600_000]);
  expect(seen[4]).toEqual({ status: 'failed', errorCode: 'mail_error' });
});

test('dispatch: another 4xx from the push service fails the task', async () => {
  const h = harness(task({ channel: 'push', deviceId: 'd1' }), { push: 'failed' });
  await dispatch(h.deps, NOW);
  expect(h.update()).toEqual({ status: 'failed', errorCode: 'push_failed' });
});

test('dispatch: a task queued before a suspension is not sent, except staff alerts', async () => {
  const quiet = harness(task(), { suspended: true });
  await dispatch(quiet.deps, NOW);
  expect(quiet.update()).toEqual({ status: 'failed', errorCode: 'suspended' });
  expect(quiet.sent).toEqual([]);
  const staff = harness(task({ kind: 'support_request' }), { suspended: true });
  await dispatch(staff.deps, NOW);
  expect(staff.update()).toEqual({ status: 'sent' });
});
