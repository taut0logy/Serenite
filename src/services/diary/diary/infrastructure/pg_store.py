from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date
from uuid import UUID

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from diary.application.ports import EntryRow, RollupRow, Tx
from diary.domain.periods import Kind
from serenite_kit.envelope import build_envelope
from serenite_kit.outbox import enqueue

ENTRY_COLS = 'id, day, revision, entry_blob, record_blob'
UNROLLED = """with p as (
    select 'week' as kind, date_trunc('week', day)::date as start from entry
      where user_id = %(u)s group by 2
    union all
    select 'month', date_trunc('month', day)::date from entry where user_id = %(u)s group by 2)
  select p.kind, p.start from p
  left join rollup r on r.user_id = %(u)s and r.kind = p.kind and r.start = p.start
  where p.start <= %(up)s and (r.start is null or r.stale)
  order by p.start, p.kind limit %(n)s"""


def _entry(r: tuple) -> EntryRow:  # type: ignore[type-arg]
    return EntryRow(*r)


class PgTx:
    def __init__(self, conn: AsyncConnection) -> None:
        self._c = conn

    async def get_entry(self, user_id: str, entry_id: UUID) -> EntryRow | None:
        cur = await self._c.execute(
            f'select {ENTRY_COLS} from entry where user_id = %s and id = %s for update',
            (user_id, entry_id),
        )
        row = await cur.fetchone()
        return _entry(row) if row else None

    async def insert_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: str | None
    ) -> bool:
        cur = await self._c.execute(
            'insert into entry (user_id, id, day, revision, entry_blob, record_blob) '
            'values (%s, %s, %s, 1, %s, %s) on conflict do nothing',
            (user_id, entry_id, day, entry, record),
        )
        return cur.rowcount == 1

    async def update_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: str | None
    ) -> int:
        cur = await self._c.execute(
            'update entry set day = %s, entry_blob = %s, record_blob = %s, '
            'revision = revision + 1, updated_at = now() '
            'where user_id = %s and id = %s returning revision',
            (day, entry, record, user_id, entry_id),
        )
        row = await cur.fetchone()
        assert row
        return int(row[0])

    async def delete_entry(self, user_id: str, entry_id: UUID) -> None:
        await self._c.execute(
            'delete from entry where user_id = %s and id = %s', (user_id, entry_id)
        )

    async def list_entries(self, user_id: str, start: date, end: date) -> list[EntryRow]:
        cur = await self._c.execute(
            f'select {ENTRY_COLS} from entry where user_id = %s and day between %s and %s '
            'order by day, updated_at, id',
            (user_id, start, end),
        )
        return [_entry(r) for r in await cur.fetchall()]

    async def has_entries(self, user_id: str, start: date, end: date) -> bool:
        cur = await self._c.execute(
            'select exists (select 1 from entry where user_id = %s and day between %s and %s)',
            (user_id, start, end),
        )
        row = await cur.fetchone()
        return bool(row and row[0])

    async def refresh_period(self, user_id: str, kind: Kind, start: date, end: date) -> None:
        if await self.has_entries(user_id, start, end):
            # The revision bump makes a rollup built from older records fail its If-Match.
            sql = (
                'update rollup set stale = true, revision = revision + 1 '
                'where user_id = %s and kind = %s and start = %s'
            )
        else:
            sql = 'delete from rollup where user_id = %s and kind = %s and start = %s'
        await self._c.execute(sql, (user_id, kind, start))

    async def get_rollup(self, user_id: str, kind: Kind, start: date) -> RollupRow | None:
        cur = await self._c.execute(
            'select kind, start, revision, blob, stale from rollup '
            'where user_id = %s and kind = %s and start = %s for update',
            (user_id, kind, start),
        )
        row = await cur.fetchone()
        return RollupRow(*row) if row else None

    async def insert_rollup(self, user_id: str, kind: Kind, start: date, blob: str) -> bool:
        cur = await self._c.execute(
            'insert into rollup (user_id, kind, start, revision, blob) values (%s, %s, %s, 1, %s) '
            'on conflict do nothing',
            (user_id, kind, start, blob),
        )
        return cur.rowcount == 1

    async def update_rollup(self, user_id: str, kind: Kind, start: date, blob: str) -> int:
        cur = await self._c.execute(
            'update rollup set blob = %s, stale = false, revision = revision + 1, '
            'updated_at = now() where user_id = %s and kind = %s and start = %s returning revision',
            (blob, user_id, kind, start),
        )
        row = await cur.fetchone()
        assert row
        return int(row[0])

    async def list_rollups(self, user_id: str, start: date, end: date) -> list[RollupRow]:
        cur = await self._c.execute(
            'select kind, start, revision, blob, stale from rollup '
            'where user_id = %s and start between %s and %s order by start, kind',
            (user_id, start, end),
        )
        return [RollupRow(*r) for r in await cur.fetchall()]

    async def unrolled_periods(
        self, user_id: str, up_to: date, limit: int
    ) -> list[tuple[Kind, date]]:
        cur = await self._c.execute(UNROLLED, {'u': user_id, 'up': up_to, 'n': limit})
        return [(k, s) for k, s in await cur.fetchall()]

    async def enqueue_saved(self, user_id: str, day: date, revision: int) -> None:
        env = build_envelope(
            'diary.entry.saved.v1', 'diary', user_id, revision,
            {'userId': user_id, 'day': day.isoformat()},
        )  # fmt: skip
        await enqueue(self._c, env)

    async def delete_all(self, user_id: str) -> None:
        for table in ('entry', 'rollup'):
            await self._c.execute(f'delete from {table} where user_id = %s', (user_id,))

    async def delete_usage(self, user_id: str) -> None:
        await self._c.execute('delete from usage where user_id = %s', (user_id,))


class PgStore:
    def __init__(self, pool: AsyncConnectionPool[AsyncConnection]) -> None:
        self._pool = pool

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[Tx]:
        async with self._pool.connection() as conn, conn.transaction():
            yield PgTx(conn)

    async def ping(self) -> bool:
        async with self._pool.connection() as conn:
            await conn.execute('select 1')
        return True
