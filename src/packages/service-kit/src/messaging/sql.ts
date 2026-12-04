import type { ReadinessCheck } from '../server.js';

export interface SqlTx {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

export interface SqlDb extends SqlTx {
  $transaction<R>(fn: (tx: SqlTx) => Promise<R>): Promise<R>;
}

// Services paste this into their first migration.
export const KIT_DDL = `
create table outbox_event (
  id uuid primary key,
  type text not null,
  subject text not null,
  envelope jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index outbox_event_pending_idx on outbox_event (created_at) where published_at is null;
create table processed_event (
  event_id uuid,
  consumer text,
  processed_at timestamptz not null default now(),
  primary key (event_id, consumer)
);
create table idempotency_key (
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

export const dbReady =
  (db: SqlDb): ReadinessCheck =>
  async () => {
    await db.$queryRawUnsafe('select 1');
    return true;
  };
