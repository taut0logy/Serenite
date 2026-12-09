import asyncio
import uuid

from nats.js import JetStreamContext
from nats.js.api import StreamConfig
from psycopg_pool import AsyncConnectionPool

from serenite_kit.envelope import build_envelope
from serenite_kit.outbox import OutboxRelay, enqueue


async def test_publishes_once_and_marks(pool: AsyncConnectionPool, js: JetStreamContext) -> None:
    prefix = f'kto{uuid.uuid4().hex[:6]}'
    stream = f'KTO{uuid.uuid4().hex[:6]}'
    event_type = f'{prefix}.entry.saved.v1'
    await js.add_stream(StreamConfig(name=stream, subjects=[f'{prefix}.>']))
    env = build_envelope(event_type, prefix, 'u1', 1, {'userId': 'u1'})
    async with pool.connection() as conn:
        await enqueue(conn, env)
    relay = OutboxRelay(pool, js, interval_s=0.05)
    relay.start()
    try:
        for _ in range(100):
            async with pool.connection() as conn:
                cur = await conn.execute('select published_at from kit.outbox_event')
                row = await cur.fetchone()
            if row and row[0]:
                break
            await asyncio.sleep(0.05)
        assert row and row[0]
        assert (await js.stream_info(stream)).state.messages == 1
    finally:
        await relay.stop()
        await js.delete_stream(stream)


async def test_failure_backs_off_without_publishing(
    pool: AsyncConnectionPool, js: JetStreamContext
) -> None:
    env = build_envelope('nostream.entry.saved.v1', 'nostream', 'u1', 1, {})
    async with pool.connection() as conn:
        await enqueue(conn, env)
    relay = OutboxRelay(pool, js, interval_s=0.05)
    assert await relay.publish_next() is False
    async with pool.connection() as conn:
        cur = await conn.execute('select attempts, retry_at > now() from kit.outbox_event')
        assert await cur.fetchone() == (1, True)
    assert await relay.publish_next() is False
