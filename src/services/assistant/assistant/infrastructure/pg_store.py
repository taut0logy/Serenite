from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from uuid import UUID

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from assistant.application.ports import ConversationRow, NotebookRow, TurnRow, Tx
from assistant.domain.persona import Persona
from assistant.infrastructure.pg_usage import BUMP

WIPE_TABLES = ('persona', 'notebook', 'conversations')
KEPT_TABLES = ('countdown', 'ladder', 'usage', 'alert_log', 'contacts')


class PgTx:
    def __init__(self, conn: AsyncConnection) -> None:
        self._c = conn

    async def bump(self, user_id: str, kind: str, bucket: str) -> int:
        cur = await self._c.execute(BUMP, (user_id, kind, bucket))
        row = await cur.fetchone()
        assert row
        return int(row[0])

    async def get_persona(self, user_id: str) -> Persona | None:
        cur = await self._c.execute(
            'select name, name_alt, voice, language, tone, diary_link, previous_name, renamed_at '
            'from persona where user_id = %s',
            (user_id,),
        )
        row = await cur.fetchone()
        if row is None:
            return None
        keys = ('name', 'nameAlt', 'voice', 'language', 'tone', 'diaryLink')
        return Persona(**dict(zip(keys, row, strict=False)), previousName=row[6], renamedAt=row[7])

    async def put_persona(self, user_id: str, p: Persona) -> None:
        await self._c.execute(
            'insert into persona (user_id, name, name_alt, voice, language, tone, diary_link, '
            'previous_name, renamed_at) values (%s, %s, %s, %s, %s, %s, %s, %s, %s) '
            'on conflict (user_id) do update set name = excluded.name, '
            'name_alt = excluded.name_alt, voice = excluded.voice, language = excluded.language, '
            'tone = excluded.tone, diary_link = excluded.diary_link, '
            'previous_name = excluded.previous_name, renamed_at = excluded.renamed_at',
            (
                user_id,
                p.name,
                p.nameAlt,
                p.voice,
                p.language,
                p.tone,
                p.diaryLink,
                p.previousName,
                p.renamedAt,
            ),
        )

    async def conversation_started(self, user_id: str, conversation_id: UUID) -> datetime | None:
        cur = await self._c.execute(
            'select started_at from conversations where id = %s and user_id = %s',
            (conversation_id, user_id),
        )
        row = await cur.fetchone()
        return row[0] if row else None

    async def get_notebook(self, user_id: str) -> NotebookRow | None:
        cur = await self._c.execute(
            'select blob, revision from notebook where user_id = %s for update', (user_id,)
        )
        row = await cur.fetchone()
        return NotebookRow(*row) if row else None

    async def insert_notebook(self, user_id: str, blob: str) -> bool:
        cur = await self._c.execute(
            'insert into notebook (user_id, blob, revision) values (%s, %s, 1) '
            'on conflict do nothing',
            (user_id, blob),
        )
        return cur.rowcount == 1

    async def update_notebook(self, user_id: str, blob: str) -> int:
        cur = await self._c.execute(
            'update notebook set blob = %s, revision = revision + 1, updated_at = now() '
            'where user_id = %s returning revision',
            (blob, user_id),
        )
        row = await cur.fetchone()
        assert row
        return int(row[0])

    async def create_conversation(self, user_id: str, conversation_id: UUID) -> None:
        await self._c.execute(
            'insert into conversations (id, user_id) values (%s, %s)', (conversation_id, user_id)
        )

    async def list_conversations(
        self, user_id: str, since: datetime, floor: datetime
    ) -> list[ConversationRow]:
        cur = await self._c.execute(
            'select id, started_at, pending_memory from conversations '
            'where user_id = %s and started_at >= greatest(%s, %s) order by started_at, id',
            (user_id, since, floor),
        )
        return [ConversationRow(*r) for r in await cur.fetchall()]

    async def owns_conversation(self, user_id: str, conversation_id: UUID) -> bool:
        cur = await self._c.execute(
            'select 1 from conversations where id = %s and user_id = %s',
            (conversation_id, user_id),
        )
        return await cur.fetchone() is not None

    async def insert_turn(self, conversation_id: UUID, seq: int, blob: str) -> bool:
        cur = await self._c.execute(
            'insert into turns (conversation_id, seq, blob) values (%s, %s, %s) '
            'on conflict do nothing',
            (conversation_id, seq, blob),
        )
        return cur.rowcount == 1

    async def list_turns(self, conversation_id: UUID) -> list[TurnRow]:
        cur = await self._c.execute(
            'select seq, blob from turns where conversation_id = %s order by seq',
            (conversation_id,),
        )
        return [TurnRow(*r) for r in await cur.fetchall()]

    async def delete_conversation(self, user_id: str, conversation_id: UUID) -> None:
        await self._c.execute(
            'delete from conversations where id = %s and user_id = %s', (conversation_id, user_id)
        )

    async def delete_older(self, cutoff: datetime) -> int:
        cur = await self._c.execute('delete from conversations where started_at < %s', (cutoff,))
        return cur.rowcount

    async def _delete(self, tables: tuple[str, ...], user_id: str) -> None:
        for table in tables:
            await self._c.execute(f'delete from {table} where user_id = %s', (user_id,))

    async def wipe(self, user_id: str) -> None:
        await self._delete(WIPE_TABLES, user_id)

    async def erase_kept(self, user_id: str) -> None:
        await self._delete(KEPT_TABLES, user_id)

    async def lock_memory(self, user_id: str) -> None:
        await self._c.execute('select pg_advisory_xact_lock(hashtextextended(%s, 0))', (user_id,))

    async def set_pending(self, conversation_id: UUID, pending: bool) -> None:
        await self._c.execute(
            'update conversations set pending_memory = %s where id = %s',
            (pending, conversation_id),
        )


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
