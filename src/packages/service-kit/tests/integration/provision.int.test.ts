import { jetstreamManager, type JetStreamManager } from '@nats-io/jetstream';
import type { NatsConnection } from '@nats-io/transport-node';
import type { ServicePolicy } from '@serenite/contracts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { provisionMessaging } from '../../src/admin.js';
import { connectAdmin } from '../helpers/nats.js';

// Test-only names, so the dev and CI streams and durables stay untouched.
const policy: Record<string, ServicePolicy> = {
  tprofile: {
    publish: ['tprofile.>'],
    subscribe: [],
    consume: [
      {
        stream: 'TPROFILE',
        filter: 'tprofile.assessment.completed.v1',
        durable: 'tprofile-reader',
      },
    ],
  },
};

const streams = [{ name: 'TPROFILE', subjects: ['tprofile.>'], maxAgeHours: 24 }];

let nc: NatsConnection;
let jsm: JetStreamManager;

beforeAll(async () => {
  nc = await connectAdmin();
  jsm = await jetstreamManager(nc);
});

afterAll(async () => {
  await jsm.streams.delete('TPROFILE').catch(() => false);
  await nc.close();
});

test("provisioning is idempotent and creates the policy's durables", async () => {
  await provisionMessaging(jsm, policy, streams);
  await provisionMessaging(jsm, policy, streams);
  const c = await jsm.consumers.info('TPROFILE', 'tprofile-reader');
  expect(c.config.filter_subject).toBe('tprofile.assessment.completed.v1');
  expect(c.config.max_deliver).toBe(5);
  expect((await jsm.streams.info('TPROFILE')).config.max_age).toBe(24 * 3600 * 1e9);
  expect((await jsm.streams.info('DLQ')).config.subjects).toEqual(['dlq.>']);
});
