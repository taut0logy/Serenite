import { join } from 'node:path';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import { AckPolicy, jetstream, jetstreamManager, type ConsumerConfig } from '@nats-io/jetstream';
import { inboxPrefix, SERVICE_POLICY, type ServiceName } from '@serenite/contracts';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

process.loadEnvFile(join(import.meta.dirname, '../../compose/.env.dev'));
const env = (key: string): string => process.env[key] ?? '';
const opened: NatsConnection[] = [];

async function connectAs(user: ServiceName | 'admin'): Promise<NatsConnection> {
  const nc = await connect({
    servers: env('NATS_URL'),
    user,
    pass: env(`NATS_${user.toUpperCase()}_PASSWORD`),
    ...(user === 'admin' ? {} : { inboxPrefix: inboxPrefix(user) }),
  });
  opened.push(nc);
  return nc;
}

// permission errors arrive async as status events, not as a flush rejection
async function publishAndFlush(nc: NatsConnection, subject: string): Promise<void> {
  let denied: Error | undefined;
  const status = nc.status();
  void (async () => {
    for await (const s of status) if (s.type === 'error') denied = s.error;
  })();
  nc.publish(subject, 'x');
  await nc.flush();
  await new Promise((resolve) => setImmediate(resolve));
  if (denied) throw denied;
}

async function pgConnect(opts: { user: string; database: string }): Promise<void> {
  const client = new pg.Client({
    host: env('PG_HOST'),
    ...opts,
    password: env(`PG_${opts.user.toUpperCase()}_PASSWORD`),
  });
  await client.connect();
  await client.end();
}

const COMPLETED = 'profile.assessment.completed.v1';
const SUMMARY = 'profile.assessment.summary.v1';

beforeAll(async () => {
  const jsm = await jetstreamManager(await connectAs('admin'));
  await jsm.streams.delete('PROFILE').catch(() => false);
  await jsm.streams.add({ name: 'PROFILE', subjects: ['profile.>'] });
  // admin provisions consumers from the policy; services cannot create them
  const rows = Object.values(SERVICE_POLICY).flatMap((p) => p.consume);
  for (const { stream, filter, durable } of rows.filter((r) => r.stream === 'PROFILE')) {
    await jsm.consumers.add(stream, {
      durable_name: durable,
      filter_subject: filter,
      ack_policy: AckPolicy.Explicit,
    });
  }
});

afterAll(async () => {
  await Promise.all(opened.map((nc) => nc.close()));
});

test('a service can publish only on its own prefix', async () => {
  const nc = await connectAs('profile');
  await expect(publishAndFlush(nc, COMPLETED)).resolves.toBeUndefined();
  await expect(publishAndFlush(nc, 'groups.membership.joined.v1')).rejects.toThrow(/permission/i);
});

test('a service can dead-letter only its own consumers', async () => {
  const nc = await connectAs('analytics');
  await expect(publishAndFlush(nc, 'dlq.analytics-summary')).resolves.toBeUndefined();
  await expect(publishAndFlush(nc, 'dlq.matcher-assessments')).rejects.toThrow(/permission/i);
});

test('analytics reads its summary consumer but not full assessment events', async () => {
  const js = jetstream(await connectAs('analytics'));
  await expect(js.consumers.get('PROFILE', 'analytics-summary')).resolves.toBeTruthy();
  await expect(js.consumers.get('PROFILE', 'matcher-assessments')).rejects.toThrow(/permission/i);
});

test('a service cannot read another service inbox', async () => {
  const analytics = await connectAs('analytics');
  let received = 0;
  const subs = ['_INBOX.>', `${inboxPrefix('matcher')}.>`].map((subject) =>
    analytics.subscribe(subject, {
      callback: (err) => {
        if (!err) received++;
      },
    }),
  );
  await jetstream(await connectAs('profile')).publish(COMPLETED, 'full');
  const matcher = jetstream(await connectAs('matcher'));
  const msg = await (await matcher.consumers.get('PROFILE', 'matcher-assessments')).next();
  expect(msg?.subject).toBe(COMPLETED);
  msg?.ack();
  await analytics.flush();
  for (const sub of subs) expect(String(await sub.closed)).toMatch(/permission/i);
  expect(received).toBe(0);
});

test('services cannot create consumers or steer deliveries', async () => {
  const jsm = await jetstreamManager(await connectAs('analytics'));
  const add = (cfg: Partial<ConsumerConfig>) =>
    jsm.consumers.add('PROFILE', {
      durable_name: 'analytics-summary',
      ack_policy: AckPolicy.Explicit,
      ...cfg,
    });
  await expect(add({ filter_subject: COMPLETED })).rejects.toThrow(/permission/i);
  // push to a subject outside its scope, e.g. another user's inbox
  await expect(add({ filter_subject: SUMMARY, deliver_subject: '_INBOX.x' })).rejects.toThrow(
    /permission/i,
  );
  // filter_subjects makes the client fall back to legacy DURABLE.CREATE
  await expect(add({ filter_subjects: [COMPLETED] })).rejects.toThrow(/permission/i);
});

test('each service database role cannot open another service database', async () => {
  await expect(pgConnect({ user: 'analytics', database: 'analytics' })).resolves.toBeUndefined();
  await expect(pgConnect({ user: 'analytics', database: 'profile' })).rejects.toThrow();
  await expect(pgConnect({ user: 'analytics', database: 'postgres' })).rejects.toThrow();
});
