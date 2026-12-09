import uuid

import httpx
from conftest import token
from psycopg_pool import AsyncConnectionPool

ALICE, BOB = token('alice'), token('bob')


def body(day: str = '2026-12-08') -> dict[str, object]:
    return {'day': day, 'entry': 'ct1', 'record': 'rc1'}


async def create(client: httpx.AsyncClient, eid: str, day: str = '2026-12-08') -> httpx.Response:
    return await client.put(
        f'/v1/diary/entries/{eid}', json=body(day), headers={**ALICE, 'If-None-Match': '*'}
    )


async def test_preconditions(client: httpx.AsyncClient) -> None:
    eid = str(uuid.uuid4())
    first = await create(client, eid)
    assert (first.status_code, first.headers['etag'], first.json()['revision']) == (200, '"1"', 1)
    again = await create(client, eid)
    assert (again.status_code, again.json()['code']) == (412, 'diary.revision_conflict')
    url = f'/v1/diary/entries/{eid}'
    stale = await client.put(url, json=body(), headers={**ALICE, 'If-Match': '"7"'})
    assert (stale.status_code, stale.json()['revision']) == (412, 1)
    none = await client.put(url, json=body(), headers=ALICE)
    assert (none.status_code, none.json()['code']) == (428, 'diary.precondition_required')
    ok = await client.put(url, json=body(), headers={**ALICE, 'If-Match': '"1"'})
    assert (ok.status_code, ok.headers['etag']) == (200, '"2"')


async def test_day_window_and_auth(client: httpx.AsyncClient) -> None:
    far = await create(client, str(uuid.uuid4()), '2026-12-11')
    assert far.status_code == 422
    assert (await client.get('/v1/diary/entries?from=2026-12-01&to=2026-12-31')).status_code == 401


async def test_isolation_and_listing(client: httpx.AsyncClient) -> None:
    eid = str(uuid.uuid4())
    await create(client, eid)
    q = '/v1/diary/entries?from=2026-12-01&to=2026-12-31'
    assert (await client.get(q, headers=BOB)).json() == {'entries': []}
    mine = (await client.get(q, headers=ALICE)).json()['entries']
    assert [(e['id'], e['entry'], e['record']) for e in mine] == [(eid, 'ct1', 'rc1')]
    gone = await client.delete(f'/v1/diary/entries/{eid}', headers={**BOB, 'If-Match': '"1"'})
    assert gone.status_code == 404
    wide = await client.get('/v1/diary/entries?from=2025-01-01&to=2026-12-31', headers=ALICE)
    assert wide.status_code == 422


async def test_save_enqueues_one_redacted_event(
    client: httpx.AsyncClient, pool: AsyncConnectionPool
) -> None:
    await create(client, str(uuid.uuid4()))
    async with pool.connection() as conn:
        cur = await conn.execute('select type, subject, envelope from kit.outbox_event')
        rows = await cur.fetchall()
    assert len(rows) == 1 and rows[0][:2] == ('diary.entry.saved.v1', 'alice')
    assert rows[0][2]['data'] == {'userId': 'alice', 'day': '2026-12-08'}
    assert rows[0][2]['aggregateVersion'] == 1
