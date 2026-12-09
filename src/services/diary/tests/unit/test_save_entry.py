from datetime import date
from uuid import uuid4

import pytest
from fakes import FakeStore

from diary.application.ports import DiaryError, Precondition
from diary.application.save_entry import save_entry

TODAY = date(2026, 12, 8)


async def put(store: FakeStore, eid, day: date, pre: Precondition) -> int:  # type: ignore[no-untyped-def]
    return await save_entry(store, 'u', eid, day, 'e', None, pre, TODAY)  # type: ignore[arg-type]


async def test_create_twice_conflicts_and_stale_update_reports_revision() -> None:
    store, eid = FakeStore(), uuid4()
    assert await put(store, eid, TODAY, Precondition(create=True)) == 1
    with pytest.raises(DiaryError) as e:
        await put(store, eid, TODAY, Precondition(create=True))
    assert (e.value.status, e.value.extra) == (412, {'revision': 1})
    assert await put(store, eid, TODAY, Precondition(revision=1)) == 2
    with pytest.raises(DiaryError) as e:
        await put(store, eid, TODAY, Precondition(revision=1))
    assert e.value.extra == {'revision': 2}


async def test_moving_a_day_refreshes_both_days_and_future_day_is_rejected() -> None:
    store, eid = FakeStore(), uuid4()
    await put(store, eid, date(2026, 11, 2), Precondition(create=True))
    store.tx.refreshed.clear()
    await put(store, eid, date(2026, 12, 8), Precondition(revision=1))
    assert ('week', date(2026, 11, 2)) in store.tx.refreshed
    assert ('week', date(2026, 12, 7)) in store.tx.refreshed
    with pytest.raises(DiaryError) as e:
        await put(store, uuid4(), date(2026, 12, 10), Precondition(create=True))
    assert e.value.status == 422
