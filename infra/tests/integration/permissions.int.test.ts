import { join } from 'node:path';
import { connect, type NatsConnection } from '@nats-io/transport-node';
import {
  AckPolicy,
  jetstream,
  jetstreamManager,
  type ConsumerConfig,
  type JetStreamManager,
} from '@nats-io/jetstream';
import {
  EmailRequested,
  inboxPrefix,
  NotificationCreated,
  SERVICE_POLICY,
  SessionRevoked,
  UserDeleted,
  type ServiceName,
} from '@serenite/contracts';
import { provisionMessaging } from '@serenite/service-kit/admin';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';

process.loadEnvFile(join(import.meta.dirname, '../../compose/.env.dev'));
const env = (key: string): string => process.env[key] ?? '';
const opened: NatsConnection[] = [];
let admin: JetStreamManager;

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

// Publishes through JetStream so the stored copy can be removed again by sequence.
async function publishAndDrop(nc: NatsConnection, stream: string, subject: string): Promise<void> {
  const ack = await jetstream(nc).publish(subject, 'x');
  expect(ack.stream).toBe(stream);
  await admin.streams.deleteMessage(stream, ack.seq);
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

// Real streams and durables are shared with dev and CI: create if missing, never delete,
// and remove only the messages these tests store.
beforeAll(async () => {
  admin = await jetstreamManager(await connectAs('admin'));
  await provisionMessaging(admin);
});

afterAll(async () => {
  await Promise.all(opened.map((nc) => nc.close()));
});

test('a service can publish only on its own prefix', async () => {
  const nc = await connectAs('profile');
  await publishAndDrop(nc, 'PROFILE', 'profile.permcheck.probe.v1');
  await expect(publishAndFlush(nc, 'groups.membership.joined.v1')).rejects.toThrow(/permission/i);
});

test('a service can dead-letter only its own consumers', async () => {
  const nc = await connectAs('analytics');
  await publishAndDrop(nc, 'DLQ', 'dlq.analytics-summary');
  await expect(publishAndFlush(nc, 'dlq.matcher-assessments')).rejects.toThrow(/permission/i);
});

test('analytics reads its summary consumer but not full assessment events', async () => {
  const js = jetstream(await connectAs('analytics'));
  await expect(js.consumers.get('PROFILE', 'analytics-summary')).resolves.toBeTruthy();
  await expect(js.consumers.get('PROFILE', 'matcher-assessments')).rejects.toThrow(/permission/i);
});

test('analytics receives the summary through its consumer and never the full event', async () => {
  const marker = `permcheck-${Date.now()}`;
  const profile = jetstream(await connectAs('profile'));
  const full = await profile.publish(COMPLETED, JSON.stringify({ marker }));
  const redacted = await profile.publish(SUMMARY, JSON.stringify({ marker }));
  const analytics = jetstream(await connectAs('analytics'));
  const consumer = await analytics.consumers.get('PROFILE', 'analytics-summary');
  const seen: string[] = [];
  let found = false;
  for (let i = 0; i < 5 && !found; i++) {
    const batch = await consumer.fetch({ max_messages: 20, expires: 1000 });
    for await (const msg of batch) {
      seen.push(msg.subject);
      found ||= msg.json<{ marker?: string }>().marker === marker;
      msg.ack();
    }
  }
  await admin.streams.deleteMessage('PROFILE', full.seq);
  await admin.streams.deleteMessage('PROFILE', redacted.seq);
  expect(found).toBe(true);
  expect(new Set(seen)).toEqual(new Set([SUMMARY]));
  for (const durable of ['matcher-assessments', 'groups-risk']) {
    await expect(analytics.consumers.get('PROFILE', durable)).rejects.toThrow(/permission/i);
  }
  const jsm = await jetstreamManager(await connectAs('analytics'));
  await expect(
    jsm.consumers.add('PROFILE', {
      durable_name: 'analytics-summary',
      ack_policy: AckPolicy.Explicit,
      filter_subject: COMPLETED,
    }),
  ).rejects.toThrow(/permission/i);
});

test('notify and scheduler each read only their own PROFILE durables', async () => {
  const reads: Array<[ServiceName, string[]]> = [
    ['notify', []],
    ['scheduler', ['scheduler-summary']],
  ];
  const all = [
    'groups-risk',
    'notify-risk',
    'scheduler-summary',
    'matcher-assessments',
    'analytics-summary',
    'analytics-research-consent',
  ];
  for (const [service, own] of reads) {
    const js = jetstream(await connectAs(service));
    for (const durable of all) {
      const read = js.consumers.get('PROFILE', durable);
      if (own.includes(durable)) await expect(read).resolves.toBeTruthy();
      else await expect(read).rejects.toThrow(/permission/i);
    }
  }
});

test('analytics pulls each of its R3 durables and publishes only analytics.>', async () => {
  const nc = await connectAs('analytics');
  const js = jetstream(nc);
  for (const { stream, durable } of SERVICE_POLICY.analytics.consume) {
    await expect(js.consumers.get(stream, durable)).resolves.toBeTruthy();
  }
  await publishAndDrop(nc, 'ANALYTICS', 'analytics.user.purged.v1');
  await expect(publishAndFlush(nc, 'profile.assessment.summary.v1')).rejects.toThrow(/permission/i);
});

test('analytics cannot read auth.user.registered, auth.email, profile.assessment.completed, profile.risk, groups.support, matcher or notify', async () => {
  const js = jetstream(await connectAs('analytics'));
  const others: Array<[string, string]> = [
    ['AUTH', 'notify-user-registered'],
    ['AUTH_EMAIL', 'notify-auth-email'],
    ['PROFILE', 'matcher-assessments'],
    ['PROFILE', 'groups-risk'],
    ['PROFILE', 'notify-risk'],
    ['GROUPS', 'notify-support-opened'],
    ['GROUPS', 'matcher-groups'],
  ];
  for (const [stream, durable] of others) {
    await expect(js.consumers.get(stream, durable)).rejects.toThrow(/permission/i);
  }
  const jsm = await jetstreamManager(await connectAs('analytics'));
  for (const [stream, filter] of [
    ['AUTH', 'auth.user.registered.v1'],
    ['AUTH_EMAIL', 'auth.email.requested.v1'],
    ['PROFILE', COMPLETED],
    ['PROFILE', 'profile.risk.escalated.v1'],
    ['GROUPS', 'groups.support.message.v1'],
  ]) {
    await expect(
      jsm.consumers.add(stream!, {
        durable_name: 'analytics-summary',
        ack_policy: AckPolicy.Explicit,
        filter_subject: filter!,
      }),
    ).rejects.toThrow(/permission/i);
  }
});

test('groups cannot read any PROFILE durable carrying thetas', async () => {
  const js = jetstream(await connectAs('groups'));
  await expect(js.consumers.get('PROFILE', 'groups-risk')).resolves.toBeTruthy();
  await expect(js.consumers.get('PROFILE', 'matcher-assessments')).rejects.toThrow(/permission/i);
  const jsm = await jetstreamManager(await connectAs('groups'));
  await expect(
    jsm.consumers.add('PROFILE', {
      durable_name: 'groups-assessments',
      ack_policy: AckPolicy.Explicit,
      filter_subject: COMPLETED,
    }),
  ).rejects.toThrow(/permission/i);
});

test('scheduler reads its five durables and publishes only scheduler.>', async () => {
  const js = jetstream(await connectAs('scheduler'));
  for (const [stream, durable] of [
    ['PROFILE', 'scheduler-summary'],
    ['GROUPS', 'scheduler-occurrence-scheduled'],
    ['GROUPS', 'scheduler-occurrence-rescheduled'],
    ['GROUPS', 'scheduler-occurrence-cancelled'],
    ['AUTH', 'scheduler-user-deleted'],
  ] as const) {
    await expect(js.consumers.get(stream, durable)).resolves.toBeTruthy();
  }
  await expect(js.consumers.get('GROUPS', 'notify-member-joined')).rejects.toThrow(/permission/i);
  await publishAndDrop(await connectAs('scheduler'), 'SCHEDULER', 'scheduler.reminder.due.v1');
  for (const subject of ['groups.membership.joined.v1', 'notify.notification.created.v1']) {
    await expect(publishAndFlush(await connectAs('scheduler'), subject)).rejects.toThrow(
      /permission/i,
    );
  }
});

test('notify reads its own durables and none of scheduler, groups or profile', async () => {
  const js = jetstream(await connectAs('notify'));
  for (const [stream, durable] of [
    ['AUTH', 'notify-user-registered'],
    ['GROUPS', 'notify-support-closed'],
    ['SCHEDULER', 'notify-reminder-due'],
    ['MEET', 'notify-meeting-started'],
    ['MATCHER', 'notify-rematch-proposed'],
  ] as const) {
    await expect(js.consumers.get(stream, durable)).resolves.toBeTruthy();
  }
  for (const [stream, durable] of [
    ['PROFILE', 'notify-risk'],
    ['PROFILE', 'scheduler-summary'],
    ['GROUPS', 'scheduler-occurrence-scheduled'],
  ] as const) {
    await expect(js.consumers.get(stream, durable)).rejects.toThrow(/permission/i);
  }
});

test('realtime hears notification created, revocations and deletions and nothing else', async () => {
  const nc = await connectAs('realtime');
  for (const subject of [NotificationCreated.type, SessionRevoked.type, UserDeleted.type]) {
    const sub = nc.subscribe(subject, { callback: () => undefined });
    await nc.flush();
    expect(sub.isClosed()).toBe(false);
    sub.unsubscribe();
  }
  for (const subject of ['groups.>', 'profile.>', 'auth.user.registered.v1']) {
    const sub = nc.subscribe(subject, { callback: () => undefined });
    await nc.flush();
    expect(String(await sub.closed)).toMatch(/permission/i);
  }
  const js = jetstream(nc);
  await expect(js.consumers.get('AUTH', 'notify-user-deleted')).rejects.toThrow(/permission/i);
  await expect(js.consumers.get('GROUPS', 'notify-support-closed')).rejects.toThrow(/permission/i);
});

test('groups and matcher each read only their own durables', async () => {
  const groups: Array<[string, string]> = [
    ['PROFILE', 'groups-risk'],
    ['AUTH', 'groups-user-registered'],
    ['AUTH', 'groups-user-updated'],
    ['AUTH', 'groups-roles-changed'],
    ['AUTH', 'groups-user-deleted'],
    ['SCHEDULER', 'groups-occurrence-tick'],
    ['MATCHER', 'groups-rematch-proposed'],
    ['MEET', 'groups-meeting-started'],
    ['MEET', 'groups-meeting-ended'],
    ['MEET', 'groups-attendance'],
  ];
  const matcher: Array<[string, string]> = [
    ['PROFILE', 'matcher-assessments'],
    ['GROUPS', 'matcher-group-changed'],
    ['GROUPS', 'matcher-member-joined'],
    ['GROUPS', 'matcher-member-left'],
    ['GROUPS', 'matcher-rematch-resolved'],
    ['SCHEDULER', 'matcher-rematch-tick'],
    ['AUTH', 'matcher-user-deleted'],
  ];
  const meet: Array<[string, string]> = [
    ['GROUPS', 'meet-member-left'],
    ['GROUPS', 'meet-support-opened'],
    ['AUTH', 'meet-user-deleted'],
  ];
  const readers: Array<[ServiceName, Array<[string, string]>, Array<[string, string]>]> = [
    ['groups', groups, [...matcher, ...meet]],
    ['matcher', matcher, [...groups, ...meet]],
    ['meet', meet, [...groups, ...matcher]],
    ['notify', [], [matcher[2]!, groups[0]!, ['PROFILE', 'matcher-assessments']]],
  ];
  for (const [service, own, other] of readers) {
    const js = jetstream(await connectAs(service));
    for (const [stream, durable] of own) {
      await expect(js.consumers.get(stream, durable)).resolves.toBeTruthy();
    }
    for (const [stream, durable] of other) {
      await expect(js.consumers.get(stream, durable)).rejects.toThrow(/permission/i);
    }
  }
});

test('meet cannot publish groups.>', async () => {
  await expect(
    publishAndFlush(await connectAs('meet'), 'groups.membership.joined.v1'),
  ).rejects.toThrow(/permission/i);
});

test('matcher cannot publish groups.> and groups cannot publish matcher.>', async () => {
  await publishAndDrop(await connectAs('groups'), 'GROUPS', 'groups.membership.joined.v1');
  await publishAndDrop(await connectAs('matcher'), 'MATCHER', 'matcher.rematch.proposed.v1');
  await expect(
    publishAndFlush(await connectAs('matcher'), 'groups.membership.joined.v1'),
  ).rejects.toThrow(/permission/i);
  await expect(
    publishAndFlush(await connectAs('groups'), 'matcher.rematch.proposed.v1'),
  ).rejects.toThrow(/permission/i);
});

test('only scheduler publishes scheduler.tick.*', async () => {
  await publishAndDrop(await connectAs('scheduler'), 'SCHEDULER', 'scheduler.tick.occurrences.v1');
  await publishAndDrop(await connectAs('admin'), 'SCHEDULER', 'scheduler.tick.rematch.v1');
  for (const service of ['groups', 'matcher', 'profile'] as const) {
    await expect(
      publishAndFlush(await connectAs(service), 'scheduler.tick.occurrences.v1'),
    ).rejects.toThrow(/permission/i);
  }
});

test('profile reads only its own user-deleted durable on AUTH', async () => {
  const js = jetstream(await connectAs('profile'));
  await expect(js.consumers.get('AUTH', 'profile-user-deleted')).resolves.toBeTruthy();
  const notify = jetstream(await connectAs('notify'));
  await expect(notify.consumers.get('AUTH', 'profile-user-deleted')).rejects.toThrow(/permission/i);
});

test('profile cannot publish outside profile.>', async () => {
  const nc = await connectAs('profile');
  await publishAndDrop(nc, 'PROFILE', 'profile.risk.escalated.v1');
  for (const subject of [
    'auth.session.revoked.v1',
    'groups.membership.joined.v1',
    'dlq.groups-risk',
  ]) {
    await expect(publishAndFlush(await connectAs('profile'), subject)).rejects.toThrow(
      /permission/i,
    );
  }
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
  // consumer info replies land in matcher's inbox without consuming anything
  const matcher = jetstream(await connectAs('matcher'));
  await (await matcher.consumers.get('PROFILE', 'matcher-assessments')).info();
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

test('services hear session revocations but no other auth subject', async () => {
  const analytics = await connectAs('analytics');
  const got: string[] = [];
  const revoked = analytics.subscribe(SessionRevoked.type, {
    callback: (err, msg) => {
      if (!err) got.push(msg.subject);
    },
  });
  const other = analytics.subscribe('auth.user.registered.v1', { callback: () => undefined });
  await analytics.flush();
  await publishAndDrop(await connectAs('auth'), 'AUTH', SessionRevoked.type);
  await analytics.flush();
  expect(String(await other.closed)).toMatch(/permission/i);
  for (let i = 0; i < 50 && got.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
  expect(got).toEqual([SessionRevoked.type]);
  expect(revoked.isClosed()).toBe(false);
});

test('notify reads email requests', async () => {
  const nc = await connectAs('notify');
  const consumer = await jetstream(nc).consumers.get('AUTH_EMAIL', 'notify-auth-email');
  const ack = await jetstream(await connectAs('auth')).publish(EmailRequested.type, 'x');
  expect(ack.stream).toBe('AUTH_EMAIL');
  const msg = await consumer.next({ expires: 2000 });
  expect(msg?.subject).toBe(EmailRequested.type);
  msg?.ack();
  await nc.flush();
  await admin.streams.deleteMessage('AUTH_EMAIL', ack.seq);
});

test('analytics cannot read the email stream', async () => {
  const js = jetstream(await connectAs('analytics'));
  await expect(js.consumers.get('AUTH_EMAIL', 'notify-auth-email')).rejects.toThrow(/permission/i);
});

test('auth.user events do not land on AUTH_EMAIL', async () => {
  const before = (await admin.streams.info('AUTH_EMAIL')).state.messages;
  await publishAndDrop(await connectAs('auth'), 'AUTH', 'auth.user.registered.v1');
  expect((await admin.streams.info('AUTH_EMAIL')).state.messages).toBe(before);
});

test('each service database role cannot open another service database', async () => {
  await expect(pgConnect({ user: 'analytics', database: 'analytics' })).resolves.toBeUndefined();
  await expect(pgConnect({ user: 'analytics', database: 'profile' })).rejects.toThrow();
  await expect(pgConnect({ user: 'analytics', database: 'postgres' })).rejects.toThrow();
  await expect(pgConnect({ user: 'notify', database: 'notify' })).resolves.toBeUndefined();
  await expect(pgConnect({ user: 'notify', database: 'auth' })).rejects.toThrow();
});
