from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import UUID

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from assistant.application.ladder_ports import LadderTx
from assistant.domain.ladder import LadderState
from serenite_kit.envelope import build_envelope
from serenite_kit.outbox import enqueue

CLAIM = """select l.user_id, c.conversation_id from ladder l join countdown c using (user_id)
  where c.status = 'running' and c.ends_at <= %s order by c.ends_at
  limit 1 for update of l skip locked"""


class PgLadderTx:
    def __init__(self, conn: AsyncConnection) -> None:
        self._c = conn

    async def load(self, user_id: str) -> LadderState:
        await self._c.execute(
            'insert into ladder (user_id, level) values (%s, 0) on conflict do nothing', (user_id,)
        )
        cur = await self._c.execute(
            'select l.level, l.last_hit, l.alerted, c.status, c.ends_at from ladder l '
            'left join countdown c using (user_id) where l.user_id = %s for update of l',
            (user_id,),
        )
        row = await cur.fetchone()
        assert row
        level, last_hit, alerted, status, ends_at = row
        return LadderState(level, last_hit, status, ends_at, alerted)

    async def save(self, user_id: str, conversation_id: UUID, state: LadderState) -> None:
        await self._c.execute(
            'update ladder set level = %s, last_hit = %s, alerted = %s where user_id = %s',
            (state.level, state.last_hit, state.alerted, user_id),
        )
        if state.countdown is None:
            await self._c.execute('delete from countdown where user_id = %s', (user_id,))
            return
        await self._c.execute(
            'insert into countdown (user_id, conversation_id, ends_at, status) '
            'values (%s, %s, %s, %s) on conflict (user_id) do update set '
            'conversation_id = excluded.conversation_id, ends_at = excluded.ends_at, '
            'status = excluded.status',
            (user_id, conversation_id, state.ends_at, state.countdown),
        )

    async def publish(self, user_id: str, level: int, now: datetime) -> None:
        cur = await self._c.execute(
            'update ladder set version = version + 1 where user_id = %s returning version',
            (user_id,),
        )
        row = await cur.fetchone()
        assert row
        at = now.astimezone(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        data = {'userId': user_id, 'level': level, 'at': at}
        await enqueue(
            self._c,
            build_envelope('assistant.risk.flagged.v1', 'assistant', user_id, row[0], data),
        )

    async def log_alert(self, user_id: str, kind: str, now: datetime) -> None:
        await self._c.execute(
            'insert into alert_log (user_id, kind, at) values (%s, %s, %s)', (user_id, kind, now)
        )

    async def claim_due(self, now: datetime) -> tuple[str, UUID] | None:
        cur = await self._c.execute(CLAIM, (now,))
        row = await cur.fetchone()
        return (row[0], row[1]) if row else None

    async def reset(self, user_id: str) -> None:
        await self._c.execute('delete from ladder where user_id = %s', (user_id,))


class PgLadder:
    def __init__(self, pool: AsyncConnectionPool[AsyncConnection]) -> None:
        self._pool = pool

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[LadderTx]:
        async with self._pool.connection() as conn, conn.transaction():
            yield PgLadderTx(conn)
