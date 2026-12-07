import { createECDH, randomBytes, randomUUID, generateKeyPairSync } from 'node:crypto';
import { Writable } from 'node:stream';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { dispatch, type DispatchDeps } from '../../src/application/dispatch.js';
import { sweep } from '../../src/application/sweep.js';
import type { Db } from '../../src/infrastructure/prisma.js';
import { createTaskStore } from '../../src/infrastructure/prisma-task-store.js';
import { SmtpMailSender } from '../../src/infrastructure/smtp-mail-sender.js';
import { loadVapid } from '../../src/infrastructure/vapid-key.js';
import { createWebPushSender } from '../../src/infrastructure/web-push-sender.js';
import { startNotify, type Harness } from './harness.js';
import { startPushStub } from './push-stub.js';

const MAILPIT = 'http://127.0.0.1:8025/api/v1';
const MINUTE = 60_000;
const DAY = 86_400_000;
const addresses: string[] = [];
const logs: string[] = [];
const vapid = loadVapid({
  NOTIFY_VAPID_PRIVATE_KEY: Buffer.from(
    generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString(),
  ).toString('base64'),
  NOTIFY_VAPID_SUBJECT: 'mailto:ops@serenite.test',
})!;
let h: Harness;
let db: Db;
let stub: Awaited<ReturnType<typeof startPushStub>>;
let deps: DispatchDeps;
const reported: string[] = [];

const log = pino(
  { level: 'info' },
  new Writable({
    write(chunk: Buffer, _enc, done) {
      logs.push(chunk.toString());
      done();
    },
  }),
);

const mailpitCount = async (to: string): Promise<number> => {
  const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages_count: number }).messages_count;
};

const subscription = () => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: randomBytes(16).toString('base64url'),
  };
};

async function seed(
  kind: 'session_reminder_15m' | 'reassess_due',
  channel: 'email' | 'push',
  opts: { email?: string; endpoint?: string; createdAt?: Date } = {},
) {
  const userId = randomUUID();
  const email = opts.email ?? `${randomUUID()}@example.com`;
  addresses.push(email);
  await db.recipient.create({ data: { userId, email, name: 'Ana' } });
  const n = await db.notification.create({
    data: {
      userId,
      kind,
      ref: { groupId: 'g1', occurrenceId: 'o1' },
      dedupeKey: randomUUID(),
      createdAt: opts.createdAt ?? new Date(),
    },
  });
  const device = opts.endpoint
    ? await db.pushDevice.create({ data: { userId, endpoint: opts.endpoint, ...subscription() } })
    : null;
  const task = await db.deliveryTask.create({
    data: { notificationId: n.id, channel, deviceId: device?.id ?? null },
  });
  return { userId, email, task, device };
}

const taskOf = (id: string) => db.deliveryTask.findUniqueOrThrow({ where: { id } });
const drain = async (): Promise<void> => {
  while (await dispatch(deps, new Date())) continue;
};

beforeAll(async () => {
  h = await startNotify('notify_dispatch', { rows: [] });
  db = h.db;
  stub = await startPushStub();
  deps = {
    tasks: createTaskStore(db, log),
    mail: new SmtpMailSender('smtp://127.0.0.1:1025', 'Serenite <no-reply@serenite.test>'),
    push: createWebPushSender({
      vapid,
      allowHosts: [stub.host],
      allowHttpForTests: true,
      log,
    }),
    origin: 'https://serenite.test',
    signals: {
      delivery: (channel, result) => void reported.push(`${channel}:${result}`),
      escalationUnreached: () => undefined,
    },
  };
}, 60_000);

beforeEach(async () => {
  await db.deliveryTask.deleteMany();
  stub.requests.length = 0;
  stub.answers.length = 0;
  logs.length = 0;
  reported.length = 0;
});

afterAll(async () => {
  for (const to of addresses) {
    await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`, {
      method: 'DELETE',
    });
  }
  await stub?.stop();
  await h?.stop();
});

test('email task sends through Mailpit and records the task id; a suppressed address is not sent', async () => {
  const sent = await seed('reassess_due', 'email');
  expect(await dispatch(deps, new Date())).toBe(true);
  expect(await dispatch(deps, new Date())).toBe(false);
  expect(await mailpitCount(sent.email)).toBe(1);
  expect(await taskOf(sent.task.id)).toMatchObject({ status: 'sent' });
  expect(await db.emailDelivery.findUnique({ where: { eventId: sent.task.id } })).toMatchObject({
    status: 'sent',
    to: sent.email,
  });

  const blocked = await seed('reassess_due', 'email');
  await db.emailSuppression.create({ data: { address: blocked.email, reason: 'test' } });
  await dispatch(deps, new Date());
  expect(await mailpitCount(blocked.email)).toBe(0);
  expect(await taskOf(blocked.task.id)).toMatchObject({
    status: 'failed',
    errorCode: 'suppressed',
  });
  expect(reported).toEqual(['email:sent', 'email:skipped']);
});

test('push task posts to the stub with VAPID Authorization, aes128gcm encoding, TTL, Urgency and Topic', async () => {
  const s = await seed('session_reminder_15m', 'push', { endpoint: `${stub.origin}/a` });
  await dispatch(deps, new Date());
  const [req] = stub.requests;
  expect(stub.requests).toHaveLength(1);
  expect(req?.path).toBe('/a');
  expect(req?.headers['authorization']).toMatch(/^vapid t=.+, k=.+/);
  expect(req?.headers['content-encoding']).toBe('aes128gcm');
  expect(req?.headers['ttl']).toBe('900');
  expect(req?.headers['urgency']).toBe('high');
  expect(req?.headers['topic']).toBe('session_reminder_15m');
  expect(req?.bytes).toBeGreaterThan(40);
  expect(await taskOf(s.task.id)).toMatchObject({ status: 'sent' });
  expect(
    (await db.pushDevice.findUniqueOrThrow({ where: { id: s.device!.id } })).lastSuccessAt,
  ).not.toBeNull();
});

test('stub answers 410: the device is deleted and the task is marked failed gone', async () => {
  const s = await seed('reassess_due', 'push', { endpoint: `${stub.origin}/gone` });
  stub.answers.push(410);
  await dispatch(deps, new Date());
  expect(await db.pushDevice.count({ where: { id: s.device!.id } })).toBe(0);
  expect(await taskOf(s.task.id)).toMatchObject({ status: 'failed', errorCode: 'gone' });
});

test('stub answers 503 then 201: retried and sent once', async () => {
  const s = await seed('reassess_due', 'push', { endpoint: `${stub.origin}/flaky` });
  stub.answers.push(503);
  await dispatch(deps, new Date());
  const waiting = await taskOf(s.task.id);
  expect(waiting).toMatchObject({ status: 'pending', attempts: 1 });
  expect(waiting.nextAt.getTime()).toBeGreaterThan(Date.now() + 20_000);
  expect(await dispatch(deps, new Date())).toBe(false);
  await db.deliveryTask.update({ where: { id: s.task.id }, data: { nextAt: new Date() } });
  await drain();
  expect(stub.requests).toHaveLength(2);
  expect(await taskOf(s.task.id)).toMatchObject({ status: 'sent', attempts: 1 });
});

test('notify: a 410 from the push stub reports push gone; a 503 reports retry', async () => {
  await seed('reassess_due', 'push', { endpoint: `${stub.origin}/gone-signal` });
  stub.answers.push(410);
  await dispatch(deps, new Date());
  await seed('reassess_due', 'push', { endpoint: `${stub.origin}/flaky-signal` });
  stub.answers.push(503);
  await dispatch(deps, new Date());
  expect(reported).toEqual(['push:gone', 'push:retry']);
});

test('an endpoint on a host outside the allow list or on a private address is never requested', async () => {
  const strict = {
    ...deps,
    push: createWebPushSender({
      vapid,
      allowHosts: ['fcm.googleapis.com'],
      allowHttpForTests: true,
    }),
  };
  const outside = await seed('reassess_due', 'push', { endpoint: `${stub.origin}/x` });
  const plain = await seed('reassess_due', 'push', { endpoint: `${stub.origin}/y` });
  const plainHttp = {
    ...deps,
    push: createWebPushSender({ vapid, allowHosts: [stub.host] }),
  };
  await dispatch(strict, new Date());
  expect(await taskOf(outside.task.id)).toMatchObject({
    status: 'failed',
    errorCode: 'push_failed',
  });
  await dispatch(plainHttp, new Date());
  expect(await taskOf(plain.task.id)).toMatchObject({ status: 'failed', errorCode: 'push_failed' });
  expect(stub.requests).toHaveLength(0);
});

test('two dispatchers on the same table send each task once', async () => {
  const paths = Array.from({ length: 8 }, (_, i) => `/t${i}`);
  for (const p of paths) await seed('reassess_due', 'push', { endpoint: `${stub.origin}${p}` });
  await Promise.all([drain(), drain()]);
  expect(stub.requests.map((r) => r.path).sort()).toEqual([...paths].sort());
  expect(await db.deliveryTask.count({ where: { status: 'sent' } })).toBe(8);
});

test('logs contain no endpoint, key or payload (log capture)', async () => {
  const bad = await seed('reassess_due', 'push', { endpoint: 'https://internal.test/secret-path' });
  const good = await seed('reassess_due', 'push', { endpoint: `${stub.origin}/secret-ok` });
  const down = await seed('reassess_due', 'push', { endpoint: 'http://127.0.0.1:1/secret-down' });
  await drain();
  const keys = await db.pushDevice.findMany();
  const text = logs.join('\n');
  expect(text).toContain('endpoint_not_allowed');
  expect(await taskOf(bad.task.id)).toMatchObject({ status: 'failed' });
  expect(await taskOf(good.task.id)).toMatchObject({ status: 'sent' });
  expect(await taskOf(down.task.id)).toMatchObject({ status: 'pending' });
  for (const k of keys) {
    for (const secret of [k.endpoint, k.p256dh, k.auth]) expect(text).not.toContain(secret);
  }
  expect(text).not.toContain('secret');
});

test('a poison row does not block the next due task', async () => {
  const early = new Date(Date.now() - 5 * MINUTE);
  const unknown = await seed('reassess_due', 'email');
  const badRef = await seed('reassess_due', 'email');
  const thrower = await seed('reassess_due', 'email');
  await db.notification.updateMany({ where: { userId: unknown.userId }, data: { kind: 'bogus' } });
  await db.notification.updateMany({ where: { userId: badRef.userId }, data: { ref: { x: 1 } } });
  for (const t of [unknown, badRef, thrower]) {
    await db.deliveryTask.update({ where: { id: t.task.id }, data: { nextAt: early } });
  }
  const fine = await seed('reassess_due', 'email');
  expect(await dispatch(deps, new Date())).toBe(true);
  expect(await dispatch(deps, new Date())).toBe(true);
  expect(await taskOf(unknown.task.id)).toMatchObject({
    status: 'failed',
    errorCode: 'invalid_task',
  });
  expect(await taskOf(badRef.task.id)).toMatchObject({
    status: 'failed',
    errorCode: 'invalid_task',
  });
  expect(
    await deps.tasks.claimDue(new Date(), () => {
      throw new Error('boom to@example.com');
    }),
  ).toBe(true);
  const backedOff = await taskOf(thrower.task.id);
  expect(backedOff).toMatchObject({ status: 'pending', attempts: 1, errorCode: 'internal_error' });
  expect(backedOff.nextAt.getTime()).toBeGreaterThan(Date.now() + 20_000);
  await drain();
  expect(await taskOf(fine.task.id)).toMatchObject({ status: 'sent' });
  expect(await taskOf(thrower.task.id)).toMatchObject({ status: 'pending', attempts: 1 });
});

test('sweep deletes notifications older than 90 days and finished tasks older than 14 days', async () => {
  const now = new Date();
  const old = await seed('reassess_due', 'email', {
    createdAt: new Date(now.getTime() - 91 * DAY),
  });
  const keep = await seed('reassess_due', 'email', {
    createdAt: new Date(now.getTime() - 20 * DAY),
  });
  await db.deliveryTask.update({
    where: { id: keep.task.id },
    data: { status: 'sent', finishedAt: new Date(now.getTime() - 15 * DAY) },
  });
  const fresh = await seed('reassess_due', 'email', {
    createdAt: new Date(now.getTime() - MINUTE),
  });
  await sweep(deps.tasks, now);
  expect(await db.deliveryTask.count({ where: { id: old.task.id } })).toBe(0);
  expect(await db.deliveryTask.count({ where: { id: keep.task.id } })).toBe(0);
  expect(await db.notification.count({ where: { userId: keep.userId } })).toBe(1);
  expect(await db.deliveryTask.count({ where: { id: fresh.task.id } })).toBe(1);
  expect(await db.notification.count({ where: { userId: old.userId } })).toBe(0);
});
