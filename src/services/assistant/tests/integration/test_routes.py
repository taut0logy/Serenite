import uuid
from datetime import UTC, datetime, timedelta

import httpx
from conftest import token
from psycopg_pool import AsyncConnectionPool

from assistant.application.conversations import sweep_conversations
from assistant.infrastructure.pg_store import PgStore

BLOB = 'aGVsbG8:d29ybGQ'


async def test_persona_round_trip(client: httpx.AsyncClient) -> None:
    h = token('alice')
    assert (await client.get('/v1/assistant/persona', headers=h)).status_code == 404
    body = {
        'name': 'Mira',
        'voice': 'male',
        'language': 'mixed',
        'tone': 'gentle',
        'diaryLink': False,
    }
    assert (await client.put('/v1/assistant/persona', json=body, headers=h)).status_code == 200
    assert (await client.get('/v1/assistant/persona', headers=h)).json() == body
    bad = await client.put('/v1/assistant/persona', json={**body, 'voice': 'robot'}, headers=h)
    assert bad.status_code == 422


async def test_notebook_preconditions(client: httpx.AsyncClient) -> None:
    h = token('alice')
    url = '/v1/assistant/notebook'
    assert (await client.get(url, headers=h)).status_code == 404
    assert (await client.put(url, json={'blob': BLOB}, headers=h)).status_code == 428
    first = await client.put(url, json={'blob': BLOB}, headers={**h, 'If-None-Match': '*'})
    assert first.json() == {'revision': 1}
    again = await client.put(url, json={'blob': BLOB}, headers={**h, 'If-None-Match': '*'})
    assert again.status_code == 412
    assert again.json()['code'] == 'assistant.revision_conflict'
    ok = await client.put(url, json={'blob': 'bmV3'}, headers={**h, 'If-Match': '"1"'})
    assert ok.json() == {'revision': 2}
    stale = await client.put(url, json={'blob': BLOB}, headers={**h, 'If-Match': '"1"'})
    assert stale.status_code == 412
    assert (await client.get(url, headers=h)).json() == {'blob': 'bmV3', 'revision': 2}
    bad = await client.put(url, json={'blob': 'not base64!'}, headers={**h, 'If-Match': '"2"'})
    assert bad.status_code == 422


async def test_turns_are_create_only_and_private(client: httpx.AsyncClient) -> None:
    h = token('alice')
    cid = (await client.post('/v1/assistant/conversations', headers=h)).json()['id']
    turn = f'/v1/assistant/conversations/{cid}/turns'
    assert (await client.put(f'{turn}/0', json={'blob': BLOB}, headers=h)).status_code == 204
    reuse = await client.put(f'{turn}/0', json={'blob': 'bmV3'}, headers=h)
    assert reuse.status_code == 409
    assert (await client.put(f'{turn}/1', json={'blob': 'bmV3'}, headers=h)).status_code == 204
    got = (await client.get(turn, headers=h)).json()['turns']
    assert got == [{'seq': 0, 'blob': BLOB}, {'seq': 1, 'blob': 'bmV3'}]
    other = token('bob')
    assert (await client.get(turn, headers=other)).status_code == 404
    assert (await client.put(f'{turn}/2', json={'blob': BLOB}, headers=other)).status_code == 404
    listed = (await client.get('/v1/assistant/conversations', headers=h)).json()
    assert [c['id'] for c in listed['conversations']] == [cid]
    assert (await client.delete(f'/v1/assistant/conversations/{cid}', headers=h)).status_code == 204
    assert (await client.get(turn, headers=h)).status_code == 404


async def test_sweep_drops_old_conversations(
    client: httpx.AsyncClient, pool: AsyncConnectionPool
) -> None:
    h = token('alice')
    old = (await client.post('/v1/assistant/conversations', headers=h)).json()['id']
    new = (await client.post('/v1/assistant/conversations', headers=h)).json()['id']
    await client.put(f'/v1/assistant/conversations/{old}/turns/0', json={'blob': BLOB}, headers=h)
    async with pool.connection() as conn:
        await conn.execute(
            "update conversations set started_at = now() - interval '31 days' where id = %s",
            (uuid.UUID(old),),
        )
    listed = (await client.get('/v1/assistant/conversations', headers=h)).json()
    assert [c['id'] for c in listed['conversations']] == [new]
    assert await sweep_conversations(PgStore(pool), datetime.now(UTC) + timedelta(seconds=1)) == 1
    async with pool.connection() as conn:
        cur = await conn.execute('select count(*) from turns')
        row = await cur.fetchone()
    assert row and row[0] == 0
