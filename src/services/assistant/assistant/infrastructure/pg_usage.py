from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

BUMP = (
    'insert into usage (user_id, kind, bucket, count) values (%s, %s, %s, 1) '
    'on conflict (user_id, kind, bucket) do update set count = usage.count + 1 returning count'
)


class PgUsage:
    def __init__(self, pool: AsyncConnectionPool[AsyncConnection]) -> None:
        self._pool = pool

    async def bump(self, user_id: str, kind: str, bucket: str) -> int:
        async with self._pool.connection() as conn:
            cur = await conn.execute(BUMP, (user_id, kind, bucket))
            row = await cur.fetchone()
        assert row
        return int(row[0])
