import { jetstreamManager, type JetStreamManager } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import { SERVICE_POLICY, type ServiceName } from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { provisionMessaging, streamName } from '../../src/messaging/provision.js';
import { connectAdmin } from '../helpers/nats.js';

let nc: NatsConnection;
let jsm: JetStreamManager;

beforeAll(async () => {
  nc = await connectAdmin();
  jsm = await jetstreamManager(nc);
});

afterAll(async () => {
  for (const s of [
    ...Object.keys(SERVICE_POLICY).map((n) => streamName(n as ServiceName)),
    'DLQ',
  ]) {
    await jsm.streams.delete(s).catch(() => false);
  }
  await nc.close();
});

test("provisioning is idempotent and creates the policy's durables", async () => {
  await provisionMessaging(jsm);
  await provisionMessaging(jsm);
  const c = await jsm.consumers.info('PROFILE', 'matcher-assessments');
  expect(c.config.filter_subject).toBe('profile.assessment.completed.v1');
  expect(c.config.max_deliver).toBe(5);
  expect((await jsm.streams.info('DLQ')).config.subjects).toEqual(['dlq.>']);
});
