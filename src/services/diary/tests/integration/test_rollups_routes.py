import uuid

import httpx
from conftest import token

H = token('alice')
WEEK = '/v1/diary/rollups/week/2026-11-30'
RANGE = '/v1/diary/rollups?from=2026-11-01&to=2026-12-31'


async def entry(client: httpx.AsyncClient, day: str) -> tuple[str, int]:
    eid = str(uuid.uuid4())
    body = {'day': day, 'entry': 'ct', 'record': None}
    r = await client.put(f'/v1/diary/entries/{eid}', json=body, headers={**H, 'If-None-Match': '*'})
    assert r.status_code == 200
    return eid, 1


async def put_week(client: httpx.AsyncClient, **headers: str) -> httpx.Response:
    return await client.put(WEEK, json={'blob': 'rb'}, headers={**H, **headers})


async def due(client: httpx.AsyncClient) -> list[dict[str, str]]:
    r = await client.get('/v1/diary/rollups/due?today=2026-12-09', headers=H)
    due: list[dict[str, str]] = r.json()['due']
    return due


async def test_due_save_stale_and_delete_rules(client: httpx.AsyncClient) -> None:
    first, _ = await entry(client, '2026-12-01')
    second, _ = await entry(client, '2026-12-02')
    await entry(client, '2026-12-09')
    assert await due(client) == [{'kind': 'week', 'start': '2026-11-30'}]
    assert (await put_week(client)).status_code == 428
    saved = await put_week(client, **{'If-None-Match': '*'})
    assert (saved.status_code, saved.headers['etag']) == (200, '"1"')
    assert await due(client) == []
    listed = (await client.get(RANGE, headers=H)).json()['rollups']
    assert [(r['kind'], r['start'], r['stale']) for r in listed] == [('week', '2026-11-30', False)]

    await client.delete(f'/v1/diary/entries/{first}', headers={**H, 'If-Match': '"1"'})
    assert (await client.get(RANGE, headers=H)).json()['rollups'][0]['stale'] is True
    assert await due(client) == [{'kind': 'week', 'start': '2026-11-30'}]
    assert (await put_week(client, **{'If-Match': '"1"'})).status_code == 412
    resaved = await put_week(client, **{'If-Match': '"2"'})
    assert (resaved.status_code, resaved.headers['etag']) == (200, '"3"')
    assert (await client.get(RANGE, headers=H)).json()['rollups'][0]['stale'] is False

    await client.delete(f'/v1/diary/entries/{second}', headers={**H, 'If-Match': '"1"'})
    assert (await client.get(RANGE, headers=H)).json() == {'rollups': []}


async def test_rollup_needs_entries_and_a_period_start(client: httpx.AsyncClient) -> None:
    assert (await put_week(client, **{'If-None-Match': '*'})).status_code == 404
    bad = await client.put(
        '/v1/diary/rollups/week/2026-12-01',
        json={'blob': 'rb'},
        headers={**H, 'If-None-Match': '*'},
    )
    assert bad.status_code == 422
    far = await client.put(
        '/v1/diary/rollups/week/9999-12-27',
        json={'blob': 'rb'},
        headers={**H, 'If-None-Match': '*'},
    )
    assert far.status_code == 422
    assert far.json()['code'] == 'diary.invalid_period'
