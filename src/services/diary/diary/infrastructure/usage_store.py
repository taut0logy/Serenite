from datetime import datetime, timedelta

from psycopg_pool import AsyncConnectionPool

from diary.domain.limits import ANALYZE_PER_DAY, ANALYZE_PER_HOUR

BUMP = (
    'insert into usage (user_id, bucket, count) values (%(u)s, %(h)s, 1), (%(u)s, %(d)s, 1) '
    'on conflict (user_id, bucket) do update set count = usage.count + 1 returning bucket, count'
)
PRUNE = (
    'delete from usage where user_id = %(u)s and '
    "((bucket like 'h:%%' and bucket < %(ch)s) or (bucket like 'd:%%' and bucket < %(cd)s))"
)


class PgUsageStore:
    def __init__(self, pool: AsyncConnectionPool) -> None:
        self._pool = pool

    async def take(self, user_id: str, now: datetime) -> bool:
        hour, day = f'h:{now:%Y-%m-%dT%H}', f'd:{now:%Y-%m-%d}'
        cutoff = f'{now - timedelta(days=2):%Y-%m-%d}'
        params = {'u': user_id, 'h': hour, 'd': day, 'ch': f'h:{cutoff}', 'cd': f'd:{cutoff}'}
        async with self._pool.connection() as conn, conn.transaction():
            await conn.execute(PRUNE, params)
            cur = await conn.execute(BUMP, params)
            counts: dict[str, int] = dict(await cur.fetchall())
        return bool(counts[hour] <= ANALYZE_PER_HOUR and counts[day] <= ANALYZE_PER_DAY)
