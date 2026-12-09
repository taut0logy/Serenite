from datetime import date

from diary.application.ports import DiaryError, Precondition, Store, conflict, not_found
from diary.domain.periods import Kind, is_period_start, period_end, valid_day


async def save_rollup(
    store: Store, user_id: str, kind: Kind, start: date, blob: str, pre: Precondition, today: date
) -> int:
    if not valid_day(start, today) or not is_period_start(kind, start):
        raise DiaryError('diary.invalid_period', 422)
    async with store.transaction() as tx:
        current = await tx.get_rollup(user_id, kind, start)
        if pre.create:
            if current is not None:
                raise conflict(current.revision)
            if not await tx.has_entries(user_id, start, period_end(kind, start)):
                raise not_found()
            if not await tx.insert_rollup(user_id, kind, start, blob):
                raced = await tx.get_rollup(user_id, kind, start)
                raise conflict(raced.revision if raced else 0)
            return 1
        if current is None:
            raise not_found()
        if current.revision != pre.revision:
            raise conflict(current.revision)
        return await tx.update_rollup(user_id, kind, start, blob)
