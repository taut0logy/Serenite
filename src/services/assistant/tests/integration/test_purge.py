import asyncio
import json
import uuid

import httpx
from conftest import token
from nats.js import JetStreamContext
from nats.js.api import AckPolicy, ConsumerConfig, DeliverPolicy
from psycopg_pool import AsyncConnectionPool

from assistant.infrastructure.consumers import on_user_deleted
from serenite_kit.consumer import run_consumer
from serenite_kit.envelope import build_envelope

TABLES = (
    'persona',
    'notebook',
    'conversations',
    'turns',
    'usage',
    'contacts',
    'ladder',
    'countdown',
)


async def seed(client: httpx.AsyncClient, pool: AsyncConnectionPool, user: str) -> None:
    h = token(user)
    persona = {
        'name': 'Mira',
        'voice': 'female',
        'language': 'en',
        'tone': 'direct',
        'diaryLink': True,
    }
    await client.put('/v1/assistant/persona', json=persona, headers=h)
    await client.put(
        '/v1/assistant/notebook', json={'blob': 'YQ'}, headers={**h, 'If-None-Match': '*'}
    )
    cid = (await client.post('/v1/assistant/conversations', headers=h)).json()['id']
    await client.put(f'/v1/assistant/conversations/{cid}/turns/0', json={'blob': 'YQ'}, headers=h)
    async with pool.connection() as conn:
        await conn.execute("insert into usage values (%s, 'live', 'd:2026-12-09', 1)", (user,))
        await conn.execute(
            'insert into contacts (id, user_id, channel, locale, key_id, sealed) '
            "values (%s, %s, 'sms', 'en', 'k1', '\\x00')",
            (uuid.uuid4(), user),
        )
        await conn.execute('insert into ladder (user_id, level) values (%s, 2)', (user,))
        await conn.execute(
            "insert into countdown values (%s, %s, now(), 'running')", (user, uuid.uuid4())
        )


async def counts(pool: AsyncConnectionPool, user: str) -> dict[str, int]:
    out: dict[str, int] = {}
    async with pool.connection() as conn:
        for t in TABLES:
            if t == 'turns':
                sql = (
                    'select count(*) from turns t join conversations c on c.id = t.conversation_id '
                    'where c.user_id = %s'
                )
            else:
                sql = f'select count(*) from {t} where user_id = %s'
            row = await (await conn.execute(sql, (user,))).fetchone()
            assert row
            out[t] = row[0]
    return out


async def test_delete_all_keeps_usage_safety_state_and_other_users(
    client: httpx.AsyncClient, pool: AsyncConnectionPool
) -> None:
    await seed(client, pool, 'alice')
    await seed(client, pool, 'bob')
    assert (await client.delete('/v1/assistant', headers=token('alice'))).status_code == 204
    assert await counts(pool, 'alice') == dict.fromkeys(TABLES, 0) | {
        'usage': 2,
        'contacts': 1,
        'ladder': 1,
        'countdown': 1,
    }
    assert await counts(pool, 'bob') == dict.fromkeys(TABLES, 1) | {'usage': 2}


async def test_user_deleted_event_purges_everything(
    client: httpx.AsyncClient, pool: AsyncConnectionPool, js: JetStreamContext
) -> None:
    user = f'gone-{uuid.uuid4().hex[:8]}'
    await seed(client, pool, user)
    durable = f'assistant-test-{uuid.uuid4().hex[:8]}'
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
            if sum((await counts(pool, user)).values()) == 0:
                return
            await asyncio.sleep(0.1)
        raise AssertionError('user was not purged')
    finally:
        task.cancel()
        await js.delete_consumer('AUTH', durable)
        await asyncio.gather(task, return_exceptions=True)
