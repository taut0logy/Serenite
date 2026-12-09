from uuid import UUID

from diary.application.ports import Precondition, Store, conflict, not_found
from diary.application.refresh import refresh_day


async def delete_entry(store: Store, user_id: str, entry_id: UUID, pre: Precondition) -> None:
    async with store.transaction() as tx:
        current = await tx.get_entry(user_id, entry_id)
        if current is None:
            raise not_found()
        if current.revision != pre.revision:
            raise conflict(current.revision)
        await tx.delete_entry(user_id, entry_id)
        await refresh_day(tx, user_id, current.day)
