import asyncio
import os
import re
import sys
import uuid
from collections.abc import AsyncIterator
from pathlib import Path

import nats
import psycopg
import pytest
from nats.js import JetStreamContext
from psycopg_pool import AsyncConnectionPool

from serenite_kit.db import create_pool, ensure_kit_schema

ENV = Path(__file__).parents[5] / 'infra' / 'compose' / '.env.dev'


def _env(key: str) -> str:
    if key in os.environ:
        return os.environ[key]
    m = re.search(rf'^{key}=(.*)$', ENV.read_text(), re.MULTILINE)
    assert m, key
    return m.group(1).strip()


@pytest.fixture
async def pool() -> AsyncIterator[AsyncConnectionPool[psycopg.AsyncConnection]]:
    name = f'diary_kit_test_{uuid.uuid4().hex[:8]}'
    base = f'postgresql://postgres:{_env("POSTGRES_PASSWORD")}@127.0.0.1:5432'
    admin = await psycopg.AsyncConnection.connect(f'{base}/postgres', autocommit=True)
    await admin.execute(f'create database {name}')
    p = create_pool(f'{base}/{name}')
    await p.open()
    async with p.connection() as conn:
        await ensure_kit_schema(conn)
    yield p
    await p.close()
    await admin.execute(f'drop database {name} with (force)')
    await admin.close()


@pytest.fixture
async def js() -> AsyncIterator[JetStreamContext]:
    nc = await nats.connect(_env('NATS_URL'), user='admin', password=_env('NATS_ADMIN_PASSWORD'))
    yield nc.jetstream()
    await nc.close()


@pytest.fixture(scope='session')
def event_loop_policy() -> asyncio.AbstractEventLoopPolicy:
    if sys.platform == 'win32':
        return asyncio.WindowsSelectorEventLoopPolicy()
    return asyncio.DefaultEventLoopPolicy()
