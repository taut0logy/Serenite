from datetime import date

from fakes import FakeStore

from diary.application.due_rollups import due_rollups

SERVER = date(2026, 12, 9)
LAST_WEEK = ('week', date(2026, 11, 30))
THIS_WEEK = ('week', date(2026, 12, 7))
THIS_MONTH = ('month', date(2026, 12, 1))


async def due(rows: list, today: date = SERVER) -> list:  # type: ignore[type-arg]
    store = FakeStore()
    store.tx.unrolled = rows
    return await due_rollups(store, 'u', today, SERVER)  # type: ignore[arg-type]


async def test_ended_periods_are_due_and_current_ones_are_not() -> None:
    assert await due([LAST_WEEK, THIS_WEEK, THIS_MONTH]) == [LAST_WEEK]


async def test_nothing_due_without_candidates() -> None:
    assert await due([]) == []


async def test_far_future_today_is_clamped() -> None:
    store = FakeStore()
    await due_rollups(store, 'u', date(2026, 12, 12), SERVER)  # type: ignore[arg-type]
    assert store.tx.asked_up_to == date(2026, 12, 10)
