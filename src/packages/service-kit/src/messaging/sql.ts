import type { ReadinessCheck } from '../server.js';

export interface SqlTx {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

export interface SqlDb extends SqlTx {
  $transaction<R>(fn: (tx: SqlTx) => Promise<R>, options?: { timeout?: number }): Promise<R>;
}

// Kept out of public so each service's Prisma schema never sees (or drops) these tables.
export const KIT_DDL = `
create schema if not exists kit;
create table if not exists kit.outbox_event (
  id uuid primary key,
  type text not null,
  subject text not null,
  envelope jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists outbox_event_pending_idx on kit.outbox_event (created_at)
  where published_at is null;
alter table kit.outbox_event add column if not exists attempts int not null default 0;
alter table kit.outbox_event add column if not exists retry_at timestamptz;
create table if not exists kit.processed_event (
  event_id uuid,
  consumer text,
  processed_at timestamptz not null default now(),
  primary key (event_id, consumer)
);
create table if not exists kit.idempotency_key (
  user_id text,
  route text,
  key text,
  request_hash text not null,
  status int,
  body jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, route, key)
);
`;

// Run at startup; the lock stops replicas racing on "if not exists".
export const ensureKitSchema = (db: SqlDb): Promise<void> =>
  db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("select pg_advisory_xact_lock(hashtext('serenite.kit_ddl'))");
    for (const statement of KIT_DDL.split(';')) {
      if (statement.trim()) await tx.$executeRawUnsafe(statement);
    }
  });

export const dbReady =
  (db: SqlDb): ReadinessCheck =>
  async () => {
    await db.$queryRawUnsafe('select 1 from kit.processed_event limit 1');
    return true;
  };
