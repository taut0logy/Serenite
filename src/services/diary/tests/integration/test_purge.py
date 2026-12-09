import asyncio
import json
import uuid

import httpx
from conftest import token
from nats.js import JetStreamContext
from nats.js.api import AckPolicy, ConsumerConfig, DeliverPolicy
from psycopg_pool import AsyncConnectionPool

from diary.infrastructure.consumers import on_user_deleted
from serenite_kit.consumer import run_consumer
from serenite_kit.envelope import build_envelope


async def seed(client: httpx.AsyncClient, pool: AsyncConnectionPool, user: str) -> None:
    r = await client.put(
        f'/v1/diary/entries/{uuid.uuid4()}',
        json={'day': '2026-12-01', 'entry': 'ct', 'record': None},
        headers={**token(user), 'If-None-Match': '*'},
    )
    assert r.status_code == 200
    async with pool.connection() as conn:
        await conn.execute("insert into usage values (%s, 'h', 1)", (user,))


async def rows(pool: AsyncConnectionPool, user: str) -> int:
    async with pool.connection() as conn:
        cur = await conn.execute('select count(*) from entry where user_id = %s', (user,))
        row = await cur.fetchone()
        assert row
        return int(row[0])


async def usage_rows(pool: AsyncConnectionPool, user: str) -> int:
    async with pool.connection() as conn:
        cur = await conn.execute('select count(*) from usage where user_id = %s', (user,))
        row = await cur.fetchone()
        assert row
        return int(row[0])


async def test_delete_everything_keeps_other_users(
    client: httpx.AsyncClient, pool: AsyncConnectionPool
) -> None:
    await seed(client, pool, 'alice')
    await seed(client, pool, 'bob')
    assert (await client.delete('/v1/diary', headers=token('alice'))).status_code == 204
    assert await rows(pool, 'alice') == 0
    assert await rows(pool, 'bob') == 1
    assert await usage_rows(pool, 'alice') == 1


async def test_user_deleted_event_purges(
    client: httpx.AsyncClient, pool: AsyncConnectionPool, js: JetStreamContext
) -> None:
    user = f'gone-{uuid.uuid4().hex[:8]}'
    await seed(client, pool, user)
    # Its own durable, so the dev diary service and its backlog are left alone.
    durable = f'diary-test-{uuid.uuid4().hex[:8]}'
    await js.add_consumer(
        'AUTH',
        ConsumerConfig(
            durable_name=durable,
            filter_subject='auth.user.deleted.v1',
            deliver_policy=DeliverPolicy.NEW,
            ack_policy=AckPolicy.EXPLICIT,
            max_deliver=5,
        ),
    )
    task = asyncio.create_task(
        run_consumer(js, pool, 'AUTH', durable, 'auth.user.deleted.v1', on_user_deleted)
    )
    env = build_envelope('auth.user.deleted.v1', 'auth', user, 1, {'userId': user})
    await js.publish('auth.user.deleted.v1', json.dumps(env).encode())
    try:
        for _ in range(200):
            async with pool.connection() as conn:
                cur = await conn.execute('select count(*) from entry where user_id = %s', (user,))
                row = await cur.fetchone()
            if row and row[0] == 0:
                assert await usage_rows(pool, user) == 0
                return
            await asyncio.sleep(0.1)
        raise AssertionError('user was not purged')
    finally:
        task.cancel()
        await js.delete_consumer('AUTH', durable)
        await asyncio.gather(task, return_exceptions=True)
