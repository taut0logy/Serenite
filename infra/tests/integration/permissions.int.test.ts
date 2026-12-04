import { join } from 'node:path';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import { AckPolicy, jetstream, jetstreamManager } from '@nats-io/jetstream';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

process.loadEnvFile(join(import.meta.dirname, '../../compose/.env.dev'));
const env = (key: string): string => process.env[key] ?? '';
const opened: NatsConnection[] = [];

async function connectAs(user: string): Promise<NatsConnection> {
  const nc = await connect({
    servers: env('NATS_URL'),
    user,
    pass: env(`NATS_${user.toUpperCase()}_PASSWORD`),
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

beforeAll(async () => {
  const jsm = await jetstreamManager(await connectAs('admin'));
  await jsm.streams.delete('PROFILE').catch(() => false);
  await jsm.streams.add({ name: 'PROFILE', subjects: ['profile.>'] });
});

afterAll(async () => {
  await Promise.all(opened.map((nc) => nc.close()));
});

test('a service can publish only on its own prefix', async () => {
  const nc = await connectAs('profile');
  await expect(publishAndFlush(nc, 'profile.assessment.completed.v1')).resolves.toBeUndefined();
  await expect(publishAndFlush(nc, 'groups.membership.joined.v1')).rejects.toThrow(/permission/i);
});

test('analytics cannot read full assessment events', async () => {
  const jsm = await jetstreamManager(await connectAs('analytics'));
  const consumer = (durable: string, filter: string) =>
    jsm.consumers.add('PROFILE', {
      durable_name: durable,
      filter_subject: filter,
      ack_policy: AckPolicy.Explicit,
    });
  await expect(consumer('analytics-x', 'profile.assessment.completed.v1')).rejects.toThrow();
  await expect(
    consumer('analytics-summary', 'profile.assessment.summary.v1'),
  ).resolves.toBeTruthy();
});

test('a service cannot pull from another service consumer', async () => {
  const matcher = await jetstreamManager(await connectAs('matcher'));
  await matcher.consumers.add('PROFILE', {
    durable_name: 'matcher-assessments',
    filter_subject: 'profile.assessment.completed.v1',
    ack_policy: AckPolicy.Explicit,
  });
  const analytics = jetstream(await connectAs('analytics'));
  await expect(analytics.consumers.get('PROFILE', 'matcher-assessments')).rejects.toThrow(
    /permission/i,
  );
});

test('the legacy durable create api is denied', async () => {
  const nc = await connectAs('matcher');
  const legacy = '$JS.API.CONSUMER.DURABLE.CREATE.PROFILE.matcher-x';
  await expect(publishAndFlush(nc, legacy)).rejects.toThrow(/permission/i);
});

test('each service database role cannot open another service database', async () => {
  await expect(pgConnect({ user: 'analytics', database: 'analytics' })).resolves.toBeUndefined();
  await expect(pgConnect({ user: 'analytics', database: 'profile' })).rejects.toThrow();
});
