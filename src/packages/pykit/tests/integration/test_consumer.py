import asyncio
import json
import uuid
from collections.abc import AsyncIterator
from contextlib import suppress
from typing import Any

import pytest
from nats.js import JetStreamContext
from nats.js.api import ConsumerConfig, StreamConfig
from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from serenite_kit.consumer import run_consumer
from serenite_kit.envelope import build_envelope


@pytest.fixture
async def setup(js: JetStreamContext) -> AsyncIterator[tuple[str, str, str, str]]:
    n = uuid.uuid4().hex[:6]
    prefix, stream, durable = f'ktc{n}', f'KTC{n}', f'ktc-{n}'
    event_type = f'{prefix}.thing.done.v1'
    await js.add_stream(StreamConfig(name=stream, subjects=[f'{prefix}.>']))
    await js.add_consumer(
        stream,
        ConsumerConfig(
            durable_name=durable,
            filter_subject=event_type,
            max_deliver=3,
            backoff=[0.05],
            ack_wait=0.05,
        ),
    )
    yield stream, durable, event_type, prefix
    await js.delete_stream(stream)
    await js.purge_stream('DLQ', subject=f'dlq.{durable}')


async def _until(cond: Any) -> None:
    for _ in range(200):
        if await cond():
            return
        await asyncio.sleep(0.05)
    raise AssertionError('timed out')


async def test_duplicate_delivery_handled_once(
    pool: AsyncConnectionPool, js: JetStreamContext, setup: tuple[str, str, str, str]
) -> None:
    stream, durable, event_type, prefix = setup
    seen: list[str] = []

    async def handler(event: dict[str, Any], conn: AsyncConnection) -> None:
        seen.append(event['id'])

    env = build_envelope(event_type, prefix, 'u1', 1, {})
    body = json.dumps(env).encode()
    await js.publish(event_type, body)
    await js.publish(event_type, body)
    task = asyncio.create_task(run_consumer(js, pool, stream, durable, event_type, handler))

    async def drained() -> bool:
        return (await js.consumer_info(stream, durable)).num_pending == 0 and bool(seen)

    try:
        await _until(drained)
        await asyncio.sleep(0.2)
        assert seen == [env['id']]
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


async def test_failing_handler_dead_letters(
    pool: AsyncConnectionPool, js: JetStreamContext, setup: tuple[str, str, str, str]
) -> None:
    stream, durable, event_type, prefix = setup
    calls = 0

    async def handler(event: dict[str, Any], conn: AsyncConnection) -> None:
        nonlocal calls
        calls += 1
        raise RuntimeError('boom')

    await js.publish(
        event_type, json.dumps(build_envelope(event_type, prefix, 'u1', 1, {})).encode()
    )
    task = asyncio.create_task(run_consumer(js, pool, stream, durable, event_type, handler))

    async def dead() -> bool:
        info = await js.stream_info('DLQ', subjects_filter=f'dlq.{durable}')
        return bool(info.state.subjects and info.state.subjects.get(f'dlq.{durable}'))

    try:
        await _until(dead)
        assert calls == 3
        async with pool.connection() as conn:
            cur = await conn.execute('select count(*) from kit.processed_event')
            assert await cur.fetchone() == (0,)
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
