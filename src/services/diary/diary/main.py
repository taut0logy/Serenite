import asyncio
import contextlib
import os
import sys
from collections.abc import Awaitable, Callable

import httpx
import nats
from fastapi import FastAPI

from diary.application.ports import Analyzer
from diary.config import load_env
from diary.http.routes import create_app
from diary.infrastructure.analyzer_fake import FakeAnalyzer
from diary.infrastructure.consumers import on_user_deleted
from diary.infrastructure.pg_store import PgStore
from diary.infrastructure.usage_store import PgUsageStore
from diary.migrate import MIGRATIONS
from serenite_kit.app import require_user, run_apps
from serenite_kit.consumer import run_consumer
from serenite_kit.db import create_pool, ensure_kit_schema
from serenite_kit.denylist import SessionDenylist, subscribe_revocations
from serenite_kit.jwks import JwksKeySource
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.migrate import migrate
from serenite_kit.outbox import OutboxRelay


def make_analyzer() -> tuple[Analyzer, Callable[[], Awaitable[None]] | None]:
    kind = os.environ.get('DIARY_ANALYZER', 'fake')
    if kind not in ('fake', 'openai'):
        raise SystemExit(f'DIARY_ANALYZER must be fake or openai, not {kind}')
    if kind == 'fake':
        return FakeAnalyzer(), None
    for name in ('DIARY_LLM_BASE_URL', 'DIARY_LLM_API_KEY', 'DIARY_LLM_MODEL'):
        if not os.environ.get(name):
            raise SystemExit(f'{name} must be set when DIARY_ANALYZER=openai')
    from diary.infrastructure.analyzer_openai import build_openai

    return build_openai(
        os.environ['DIARY_LLM_BASE_URL'],
        os.environ['DIARY_LLM_API_KEY'],
        os.environ['DIARY_LLM_MODEL'],
    )


async def main() -> None:
    load_env()
    pool = create_pool(os.environ['DATABASE_URL'])
    await pool.open()
    async with pool.connection() as conn:
        await ensure_kit_schema(conn)
        await migrate(conn, MIGRATIONS)
    nc = await nats.connect(
        os.environ['NATS_URL'],
        user='diary',
        password=os.environ['NATS_PASSWORD'],
        inbox_prefix=b'_INBOX_diary',
    )
    js = nc.jetstream()
    denylist = SessionDenylist()
    await subscribe_revocations(nc, denylist)
    http = httpx.AsyncClient(timeout=5)
    verifier = UserTokenVerifier(JwksKeySource(os.environ['AUTH_JWKS_URL'], http), denylist)
    store = PgStore(pool)
    relay = OutboxRelay(pool, js)
    analyzer, close_llm = make_analyzer()
    relay.start()

    async def ready() -> bool:
        return nc.is_connected and await store.ping()

    tasks = [
        asyncio.create_task(
            run_apps(
                create_app(store, PgUsageStore(pool), analyzer, require_user(verifier)),
                FastAPI(),
                int(os.environ.get('DIARY_PORT', '4100')),
                int(os.environ.get('DIARY_INTERNAL_PORT', '4101')),
                ready,
            )
        ),
        asyncio.create_task(
            run_consumer(
                js, pool, 'AUTH', 'diary-user-deleted', 'auth.user.deleted.v1', on_user_deleted
            )
        ),
    ]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await relay.stop()
        with contextlib.suppress(Exception):
            await nc.drain()
        await http.aclose()
        if close_llm:
            await close_llm()
        await pool.close()


if __name__ == '__main__':
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
