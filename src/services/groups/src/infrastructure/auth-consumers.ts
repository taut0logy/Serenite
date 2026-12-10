import type { JetStreamClient } from '@nats-io/jetstream';
import {
  SERVICE_POLICY,
  UserDeleted,
  UserRegistered,
  UserRestored,
  UserRolesChanged,
  UserSuspended,
  UserUpdated,
  type EventDef,
  type EventEnvelope,
} from '@serenite/contracts';
import { startConsumer } from '@serenite/service-kit';
import type pino from 'pino';
import { purgeUser } from '../application/purge-user.js';
import {
  projectName,
  projectRoles,
  projectSuspended,
  type ProjectDeps,
} from '../application/project-user.js';
import type { Db, Tx } from './prisma.js';
import { createGroupStore } from './prisma-group-store.js';
import { createSupportStore } from './prisma-support-store.js';
import { createUserDirectory } from './prisma-user-directory.js';
import { createUserPurge } from './prisma-user-purge.js';

const deps = (tx: Tx): ProjectDeps => ({
  directory: createUserDirectory(tx),
  groups: createGroupStore(tx),
  support: createSupportStore(tx),
  clock: () => new Date(),
});

export async function startAuthConsumers(opts: {
  js: JetStreamClient;
  db: Db;
  log: pino.Logger;
  durable?: (policyDurable: string) => string;
}) {
  const start = <T>(def: EventDef<T>, handler: (e: EventEnvelope<T>, tx: Tx) => Promise<void>) => {
    const policy = SERVICE_POLICY.groups.consume.find((c) => c.filter === def.type);
    if (!policy) throw new Error(`SERVICE_POLICY has no groups consumer for ${def.type}`);
    return startConsumer<T, Tx>({
      js: opts.js,
      db: opts.db,
      log: opts.log,
      stream: policy.stream,
      durable: opts.durable?.(policy.durable) ?? policy.durable,
      def,
      handler,
    });
  };
  const running = await Promise.all([
    start(UserRegistered, (e, tx) =>
      projectName(deps(tx), e.data.userId, e.data.name, e.aggregateVersion),
    ),
    start(UserUpdated, (e, tx) =>
      projectName(deps(tx), e.data.userId, e.data.name, e.aggregateVersion),
    ),
    start(UserRolesChanged, (e, tx) =>
      projectRoles(deps(tx), e.data.userId, e.data.roles, e.aggregateVersion),
    ),
    start(UserSuspended, (e, tx) =>
      projectSuspended(deps(tx), e.data.userId, true, e.aggregateVersion),
    ),
    start(UserRestored, (e, tx) =>
      projectSuspended(deps(tx), e.data.userId, false, e.aggregateVersion),
    ),
    start(UserDeleted, (e, tx) =>
      purgeUser({ ...deps(tx), purge: createUserPurge(tx) }, e.data.userId),
    ),
  ]);
  return {
    ready: async () => (await Promise.all(running.map((c) => c.ready()))).every(Boolean),
    stop: async () => void (await Promise.all(running.map((c) => c.stop()))),
  };
}
