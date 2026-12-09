from datetime import date
from uuid import UUID

from diary.application.ports import DiaryError, Precondition, Store, conflict, not_found
from diary.application.refresh import refresh_day
from diary.domain.periods import valid_day


async def save_entry(
    store: Store,
    user_id: str,
    entry_id: UUID,
    day: date,
    entry: str,
    record: str | None,
    pre: Precondition,
    today: date,
) -> int:
    if not valid_day(day, today):
        raise DiaryError('diary.invalid_day', 422)
    async with store.transaction() as tx:
        current = await tx.get_entry(user_id, entry_id)
        if pre.create:
            if current is not None:
                raise conflict(current.revision)
            if not await tx.insert_entry(user_id, entry_id, day, entry, record):
                raced = await tx.get_entry(user_id, entry_id)
                raise conflict(raced.revision if raced else 0)
            revision = 1
        else:
            if current is None:
                raise not_found()
            if current.revision != pre.revision:
                raise conflict(current.revision)
            revision = await tx.update_entry(user_id, entry_id, day, entry, record)
            if current.day != day:
                await refresh_day(tx, user_id, current.day)
        await refresh_day(tx, user_id, day)
        await tx.enqueue_saved(user_id, day, revision)
        return revision
