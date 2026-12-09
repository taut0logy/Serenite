from datetime import date

from diary.application.ports import DiaryError, EntryRow, RollupRow, Store
from diary.domain.limits import RANGE_MAX_DAYS


def check_range(start: date, end: date) -> None:
    if end < start or (end - start).days > RANGE_MAX_DAYS:
        raise DiaryError('diary.invalid_range', 422)


async def list_entries(store: Store, user_id: str, start: date, end: date) -> list[EntryRow]:
    check_range(start, end)
    async with store.transaction() as tx:
        return await tx.list_entries(user_id, start, end)


async def list_rollups(store: Store, user_id: str, start: date, end: date) -> list[RollupRow]:
    check_range(start, end)
    async with store.transaction() as tx:
        return await tx.list_rollups(user_id, start, end)
