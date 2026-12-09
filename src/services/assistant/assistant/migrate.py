import asyncio
import os
import sys
from pathlib import Path

import psycopg

from assistant.config import load_env
from serenite_kit.db import ensure_kit_schema
from serenite_kit.migrate import migrate

MIGRATIONS = Path(__file__).parents[1] / 'migrations'


async def run(url: str) -> list[str]:
    async with await psycopg.AsyncConnection.connect(url, autocommit=True) as conn:
        await ensure_kit_schema(conn)
        return await migrate(conn, MIGRATIONS)


if __name__ == '__main__':
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    load_env()
    print(asyncio.run(run(os.environ['DATABASE_URL'])))
