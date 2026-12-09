import logging
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from conftest import token
from psycopg_pool import AsyncConnectionPool

from diary.infrastructure.usage_store import PgUsageStore

H = token('alice')
URL = '/v1/diary/analyze'
BODY = {'text': 'Could not sleep, work tomorrow', 'today': '2026-12-09', 'locale': 'en'}


async def test_fake_analyzer_returns_a_record(client: httpx.AsyncClient) -> None:
    r = await client.post(URL, json=BODY, headers=H)
    assert r.status_code == 200 and r.json()['concern'] is False
    record = r.json()['record']
    assert record['themes'] == ['sleep', 'work']
    assert record['plans'][0]['on'] == '2026-12-10'


async def test_risky_text_sets_concern_and_still_gets_a_record(client: httpx.AsyncClient) -> None:
    r = await client.post(URL, json={**BODY, 'text': 'I want to kill myself'}, headers=H)
    assert r.json()['concern'] is True and r.json()['record']


async def test_budget_is_shared_by_both_routes_and_limited_to_30_an_hour(
    client: httpx.AsyncClient,
) -> None:
    rollup = {'kind': 'week', 'records': [{'summary': 's'}], 'locale': 'en'}
    for i in range(30):
        route = URL if i % 2 else '/v1/diary/rollups/analyze'
        r = await client.post(route, json=BODY if i % 2 else rollup, headers=H)
        assert r.status_code == 200, i
    r = await client.post(URL, json=BODY, headers=H)
    assert r.status_code == 429 and r.json()['code'] == 'diary.rate_limited'
    r = await client.post(URL, json={**BODY, 'text': 'I want to kill myself'}, headers=H)
    assert r.status_code == 429 and r.json()['concern'] is True


async def test_usage_store_resets_per_hour_and_caps_the_day(
    pool: AsyncConnectionPool,
) -> None:
    store = PgUsageStore(pool)
    start = datetime(2026, 12, 9, 0, 30, tzinfo=UTC)
    for hour in range(4):
        now = start + timedelta(hours=hour)
        assert all([await store.take('u', now) for _ in range(30)])
    assert not await store.take('u', start + timedelta(hours=4))
    assert not await store.take('u', start)
    assert await store.take('u', start + timedelta(days=1))


async def test_oversize_text_is_422_and_nothing_echoes_the_text(
    client: httpx.AsyncClient, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    secret = 'zebra-secret-' + 'x' * 20_000
    r = await client.post(URL, json={**BODY, 'text': secret}, headers=H)
    assert r.status_code == 422 and 'zebra-secret' not in r.text
    ok = await client.post(URL, json={**BODY, 'text': 'quokka-private diary'}, headers=H)
    assert ok.status_code == 200
    assert 'zebra-secret' not in caplog.text and 'quokka-private' not in caplog.text
