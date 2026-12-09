import asyncio
import logging
from datetime import UTC, datetime
from typing import Any

from psycopg import AsyncConnection

from assistant.application.conversations import sweep_conversations
from assistant.application.ports import Store
from assistant.application.purge import purge_user
from assistant.infrastructure.pg_ladder import PgLadderTx
from assistant.infrastructure.pg_store import PgTx

log = logging.getLogger('serenite')
SWEEP_EVERY_S = 24 * 3600


async def on_user_deleted(event: dict[str, Any], conn: AsyncConnection) -> None:
    await purge_user(PgTx(conn), event['data']['userId'])


async def on_support_closed(event: dict[str, Any], conn: AsyncConnection) -> None:
    await PgLadderTx(conn).reset(event['data']['memberId'])


async def sweep_loop(store: Store, every: float = SWEEP_EVERY_S) -> None:
    while True:
        try:
            await sweep_conversations(store, datetime.now(UTC))
        except Exception:
            log.exception('conversation sweep failed')
        await asyncio.sleep(every)
