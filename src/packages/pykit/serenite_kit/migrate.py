import re
from pathlib import Path

from psycopg import AsyncConnection

NAME_RE = re.compile(r'^\d{4}_.+\.sql$')
LOCK = "select pg_advisory_xact_lock(hashtext('serenite.migrate'))"


async def _applied(conn: AsyncConnection) -> set[str]:
    await conn.execute(LOCK)
    await conn.execute('create schema if not exists kit')
    await conn.execute(
        'create table if not exists kit.schema_migration '
        '(name text primary key, applied_at timestamptz not null default now())'
    )
    cur = await conn.execute('select name from kit.schema_migration')
    return {r[0] for r in await cur.fetchall()}


def _files(directory: Path) -> list[Path]:
    return sorted(p for p in directory.iterdir() if NAME_RE.match(p.name))


async def migrate(conn: AsyncConnection, directory: Path) -> list[str]:
    files = _files(directory)
    async with conn.transaction():
        missing = await _applied(conn) - {p.name for p in files}
    if missing:
        raise RuntimeError(f'applied migrations missing from {directory}: {sorted(missing)}')
    ran: list[str] = []
    for path in files:
        async with conn.transaction():
            if path.name in await _applied(conn):
                continue
            await conn.execute(path.read_text(encoding='utf-8'))
            await conn.execute('insert into kit.schema_migration (name) values (%s)', (path.name,))
            ran.append(path.name)
    return ran
