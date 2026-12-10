import asyncio
import os
import re
import sys
import time
import uuid
from collections.abc import AsyncIterator
from pathlib import Path

import httpx
import jwt
import nats
import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from nats.js import JetStreamContext
from psycopg_pool import AsyncConnectionPool

from assistant.application.rule_sets import RuleCache
from assistant.http.routes import create_app
from assistant.infrastructure.pg_rules import PgRules
from assistant.infrastructure.pg_store import PgStore
from assistant.infrastructure.pg_usage import PgUsage
from assistant.migrate import run as run_migrations
from serenite_kit.app import install_access_log, require_user
from serenite_kit.db import create_pool
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.problems import install_problems

ENV = Path(__file__).parents[5] / 'infra' / 'compose' / '.env.dev'
KEY = Ed25519PrivateKey.generate()


def _env(key: str) -> str:
    if key in os.environ:
        return os.environ[key]
    m = re.search(rf'^{key}=(.*)$', ENV.read_text(), re.MULTILINE)
    assert m, key
    return m.group(1).strip()


class Keys:
    async def key(self, kid: str):  # type: ignore[no-untyped-def]
        return KEY.public_key()


def token(
    user: str, role: str = 'user', amr: tuple[str, ...] = ('pwd',), age: int = 0
) -> dict[str, str]:
    now = int(time.time())
    claims = {
        'sub': user,
        'sid': f's-{user}',
        'roles': [role],
        'auth_time': now - age,
        'amr': list(amr),
        'iss': 'auth',
        'aud': 'serenite-api',
        'iat': now,
        'exp': now + 300,
    }
    jwt_ = jwt.encode(claims, KEY, algorithm='EdDSA', headers={'kid': 'k1'})
    return {'authorization': f'Bearer {jwt_}'}


@pytest.fixture(scope='session')
def event_loop_policy() -> asyncio.AbstractEventLoopPolicy:
    if sys.platform == 'win32':
        return asyncio.WindowsSelectorEventLoopPolicy()
    return asyncio.DefaultEventLoopPolicy()


@pytest.fixture
async def pool() -> AsyncIterator[AsyncConnectionPool[psycopg.AsyncConnection]]:
    name = f'assistant_test_{uuid.uuid4().hex[:8]}'
    base = f'postgresql://postgres:{_env("POSTGRES_PASSWORD")}@127.0.0.1:5432'
    admin = await psycopg.AsyncConnection.connect(f'{base}/postgres', autocommit=True)
    await admin.execute(f'create database {name}')
    await run_migrations(f'{base}/{name}')
    p = create_pool(f'{base}/{name}')
    await p.open()
    yield p
    await p.close()
    await admin.execute(f'drop database {name} with (force)')
    await admin.close()


@pytest.fixture
async def js() -> AsyncIterator[JetStreamContext]:
    nc = await nats.connect(_env('NATS_URL'), user='admin', password=_env('NATS_ADMIN_PASSWORD'))
    yield nc.jetstream()
    await nc.close()


@pytest.fixture
async def client(
    pool: AsyncConnectionPool[psycopg.AsyncConnection],
) -> AsyncIterator[httpx.AsyncClient]:
    rules = PgRules(pool)
    app = create_app(
        PgStore(pool),
        require_user(UserTokenVerifier(Keys())),
        rules,
        RuleCache(rules),
        usage=PgUsage(pool),
    )
    install_problems(app)
    install_access_log(app)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url='http://assistant'
    ) as c:
        yield c
