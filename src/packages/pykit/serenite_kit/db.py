from typing import LiteralString

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

KIT_DDL: tuple[LiteralString, ...] = (
    'create schema if not exists kit',
    """create table if not exists kit.outbox_event (
  id uuid primary key,
  type text not null,
  subject text not null,
  envelope jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz
)""",
    """create index if not exists outbox_event_pending_idx on kit.outbox_event (created_at)
  where published_at is null""",
    'alter table kit.outbox_event add column if not exists attempts int not null default 0',
    'alter table kit.outbox_event add column if not exists retry_at timestamptz',
    """create table if not exists kit.processed_event (
  event_id uuid,
  consumer text,
  processed_at timestamptz not null default now(),
  primary key (event_id, consumer)
)""",
)


def create_pool(url: str) -> AsyncConnectionPool[AsyncConnection]:
    return AsyncConnectionPool(url, open=False, kwargs={'autocommit': False})


async def ensure_kit_schema(conn: AsyncConnection) -> None:
    async with conn.transaction():
        await conn.execute("select pg_advisory_xact_lock(hashtext('serenite.kit_ddl'))")
        for statement in KIT_DDL:
            await conn.execute(statement)
