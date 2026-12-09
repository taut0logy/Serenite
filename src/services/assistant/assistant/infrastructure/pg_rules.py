import json
from collections.abc import Sequence

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb
from psycopg_pool import AsyncConnectionPool

from assistant.application.rule_sets import RuleSetRow
from assistant.domain.levels import Rule

LOCK = "select pg_advisory_xact_lock(hashtext('assistant.rules'))"


def _rules(entries: list[dict[str, object]], signed: bool) -> list[Rule]:
    return [
        Rule(str(e['id']), int(str(e['level'])), e['lang'], str(e['pattern']), signed)  # type: ignore[arg-type]
        for e in entries
    ]


class PgRules:
    def __init__(self, pool: AsyncConnectionPool[AsyncConnection]) -> None:
        self._pool = pool

    async def active_rules(self) -> list[Rule]:
        async with self._pool.connection() as conn:
            cur = await conn.execute("select entries from rule_sets where status = 'active'")
            row = await cur.fetchone()
        return _rules(row[0], True) if row else []

    async def list_sets(self) -> list[RuleSetRow]:
        async with self._pool.connection() as conn:
            cur = await conn.execute(
                'select version, status, entries, created_by, created_at, signed_by, signed_at '
                'from rule_sets order by version desc'
            )
            rows = await cur.fetchall()
        return [
            RuleSetRow(r[0], r[1], _rules(r[2], r[1] == 'active'), r[3], r[4], r[5], r[6])
            for r in rows
        ]

    async def create_draft(self, entries: Sequence[Rule], user_id: str) -> int:
        body = [
            {'id': e.id, 'level': e.level, 'lang': e.lang, 'pattern': e.pattern} for e in entries
        ]
        async with self._pool.connection() as conn:
            cur = await conn.execute(
                "insert into rule_sets (status, entries, created_by) values ('draft', %s, %s) "
                'returning version',
                (Jsonb(body, dumps=lambda o: json.dumps(o, ensure_ascii=False)), user_id),
            )
            row = await cur.fetchone()
        assert row
        return int(row[0])

    async def sign_off(self, version: int, user_id: str) -> str | None:
        async with self._pool.connection() as conn, conn.transaction():
            await conn.execute(LOCK)
            cur = await conn.execute('select status from rule_sets where version = %s', (version,))
            row = await cur.fetchone()
            if row is None:
                return 'missing'
            if row[0] != 'draft':
                return 'not_draft'
            await conn.execute("update rule_sets set status = 'retired' where status = 'active'")
            await conn.execute(
                "update rule_sets set status = 'active', signed_by = %s, signed_at = now() "
                'where version = %s',
                (user_id, version),
            )
        return None
