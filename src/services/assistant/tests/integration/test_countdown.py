import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from psycopg_pool import AsyncConnectionPool

from assistant.application.countdown import fire_due
from assistant.application.ladder_actions import Ladder
from assistant.domain.levels import Level
from assistant.infrastructure.consumers import on_support_closed
from assistant.infrastructure.pg_ladder import PgLadder

T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
SIGNED = Level(2, True)
CONV = uuid4()


class Alerts:
    def __init__(self) -> None:
        self.users: list[str] = []

    async def alert(self, user_id: str) -> int:
        await asyncio.sleep(0.05)
        self.users.append(user_id)
        return 1


async def nothing(user_id: str, view: Any) -> None: ...


def ladder(pool: AsyncConnectionPool, alerts: Alerts, now: datetime = T0) -> Ladder:
    return Ladder(PgLadder(pool), alerts, lambda: now)


async def flagged(pool: AsyncConnectionPool, user: str) -> list[int]:
    async with pool.connection() as conn:
        cur = await conn.execute(
            "select (envelope->'data'->>'level')::int from kit.outbox_event "
            "where type = 'assistant.risk.flagged.v1' and subject = %s order by created_at, id",
            (user,),
        )
        return [r[0] for r in await cur.fetchall()]


async def test_signed_level_two_publishes_once_and_returns_the_countdown(
    pool: AsyncConnectionPool,
) -> None:
    lad = ladder(pool, Alerts())
    view = await lad.reach('u1', CONV, SIGNED)
    await lad.reach('u1', uuid4(), SIGNED)
    assert view.countdownEndsAt == T0 + timedelta(seconds=120) and view.responderOffered
    assert await flagged(pool, 'u1') == [2]


async def test_classifier_only_level_two_has_no_countdown(pool: AsyncConnectionPool) -> None:
    view = await ladder(pool, Alerts()).reach('u2', CONV, Level(2, False))
    assert view.countdownEndsAt is None and view.responderOffered
    assert await fire_due(PgLadder(pool), Alerts(), T0 + timedelta(hours=1), nothing) == 0


async def test_not_now_stops_the_countdown_and_logs_it(pool: AsyncConnectionPool) -> None:
    alerts, lad = Alerts(), ladder(pool, Alerts())
    await lad.reach('u3', CONV, SIGNED)
    await lad.not_now('u3', CONV)
    assert await fire_due(PgLadder(pool), alerts, T0 + timedelta(minutes=5), nothing) == 0
    async with pool.connection() as conn:
        cur = await conn.execute("select kind, contact_id from alert_log where user_id = 'u3'")
        assert await cur.fetchall() == [('stopped', None)]


async def test_a_new_loop_fires_a_due_row_and_raises_to_level_three(
    pool: AsyncConnectionPool,
) -> None:
    await ladder(pool, Alerts()).reach('u4', CONV, SIGNED)
    alerts, seen = Alerts(), []

    async def on_fired(user_id: str, view: Any) -> None:
        seen.append(view)

    assert await fire_due(PgLadder(pool), alerts, T0 + timedelta(seconds=119), on_fired) == 0
    assert await fire_due(PgLadder(pool), alerts, T0 + timedelta(seconds=120), on_fired) == 1
    assert alerts.users == ['u4'] and seen[0].level == 3 and seen[0].contactsAlerted
    assert await flagged(pool, 'u4') == [2, 3]


async def test_two_loops_alert_once(pool: AsyncConnectionPool) -> None:
    await ladder(pool, Alerts()).reach('u5', CONV, SIGNED)
    alerts, later = Alerts(), T0 + timedelta(minutes=3)
    counts = await asyncio.gather(
        fire_due(PgLadder(pool), alerts, later, nothing),
        fire_due(PgLadder(pool), alerts, later, nothing),
    )
    assert sorted(counts) == [0, 1] and alerts.users == ['u5']


async def test_level_three_alerts_through_the_loop(pool: AsyncConnectionPool) -> None:
    view = await ladder(pool, Alerts()).reach('u6', CONV, Level(3, True))
    assert view.contactsAlerted is None and view.countdownEndsAt is None
    alerts = Alerts()
    assert await fire_due(PgLadder(pool), alerts, T0, nothing) == 1
    assert alerts.users == ['u6'] and await flagged(pool, 'u6') == [3]


async def test_support_closed_resets_the_ladder(pool: AsyncConnectionPool) -> None:
    await ladder(pool, Alerts()).reach('u7', CONV, SIGNED)
    async with pool.connection() as conn:
        await on_support_closed({'data': {'threadId': 't', 'memberId': 'u7'}}, conn)
    view = await ladder(pool, Alerts(), T0 + timedelta(minutes=1)).reach('u7', CONV, SIGNED)
    assert view.countdownEndsAt == T0 + timedelta(minutes=3)
    assert await flagged(pool, 'u7') == [2, 2]
