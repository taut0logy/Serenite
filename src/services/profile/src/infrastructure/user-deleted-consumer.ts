import type { JetStreamClient } from '@nats-io/jetstream';
import { SERVICE_POLICY, UserDeleted } from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { purgeUser } from '../application/purge-user.js';
import type { Db, Tx } from './prisma.js';
import { createUserPurge } from './prisma-user-purge.js';

const policy = SERVICE_POLICY.profile.consume.find((c) => c.filter === UserDeleted.type);
if (!policy) throw new Error('SERVICE_POLICY has no profile consumer for user deletion');

export const startUserDeletedConsumer = (opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  durable?: string;
}) =>
  startConsumer<{ userId: string }, Tx>({
    ...opts,
    stream: policy.stream,
    durable: opts.durable ?? policy.durable,
    def: UserDeleted,
    handler: (event, tx) => purgeUser(createUserPurge(tx), event.data.userId),
  });
