import asyncio
import json
import logging
from typing import Any

from nats.js import JetStreamContext
from psycopg import AsyncConnection
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

log = logging.getLogger('serenite')

CLAIM = """select id, type, envelope from kit.outbox_event o where published_at is null
  and (o.retry_at is null or o.retry_at <= now())
  and not exists (select 1 from kit.outbox_event p where p.subject = o.subject
    and p.published_at is null and (p.created_at, p.id) < (o.created_at, o.id))
  order by created_at, id limit 1 for update skip locked"""

BACKOFF = """update kit.outbox_event set attempts = attempts + 1,
  retry_at = now() + least(interval '1 second' * power(2, attempts), interval '60 seconds')
  where id = %s"""


async def enqueue(conn: AsyncConnection, envelope: dict[str, Any]) -> None:
    await conn.execute(
        'insert into kit.outbox_event (id, type, subject, envelope) values (%s, %s, %s, %s)',
        (envelope['id'], envelope['type'], envelope['subject'], Jsonb(envelope)),
    )


class OutboxRelay:
    def __init__(
        self,
        pool: AsyncConnectionPool[AsyncConnection],
        js: JetStreamContext,
        batch: int = 100,
        interval_s: float = 0.5,
    ) -> None:
        self._pool, self._js, self._batch, self._interval = pool, js, batch, interval_s
        self._stop = asyncio.Event()
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        self._task = asyncio.create_task(self._run())

    async def stop(self) -> None:
        self._stop.set()
        if self._task:
            await self._task

    async def publish_next(self) -> bool:
        async with self._pool.connection() as conn:
            cur = await conn.execute(CLAIM)
            row = await cur.fetchone()
            if row is None:
                return False
            row_id, event_type, envelope = row
            try:
                await self._js.publish(
                    event_type,
                    json.dumps(envelope).encode(),
                    headers={'Nats-Msg-Id': str(row_id)},
                )
            except Exception:
                log.exception('outbox publish failed')
                await conn.execute(BACKOFF, (row_id,))
                return False
            await conn.execute(
                'update kit.outbox_event set published_at = now() where id = %s', (row_id,)
            )
            return True

    async def _cycle(self) -> int:
        sent = 0
        while sent < self._batch and not self._stop.is_set() and await self.publish_next():
            sent += 1
        return sent

    async def _run(self) -> None:
        while not self._stop.is_set():
            sent = 0
            try:
                sent = await self._cycle()
            except Exception:
                log.exception('outbox cycle failed')
            if sent < self._batch:
                try:
                    await asyncio.wait_for(self._stop.wait(), self._interval)
                except TimeoutError:
                    pass
