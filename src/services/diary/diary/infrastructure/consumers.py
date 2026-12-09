from typing import Any

from psycopg import AsyncConnection

from diary.application.purge_user import purge_user
from diary.infrastructure.pg_store import PgTx


async def on_user_deleted(event: dict[str, Any], conn: AsyncConnection) -> None:
    await purge_user(PgTx(conn), event['data']['userId'])
