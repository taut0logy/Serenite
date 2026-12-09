from assistant.application.ports import NotebookRow, Precondition, Store, conflict, not_found


async def load_notebook(store: Store, user_id: str) -> NotebookRow:
    async with store.transaction() as tx:
        row = await tx.get_notebook(user_id)
    if row is None:
        raise not_found()
    return row


async def save_notebook(store: Store, user_id: str, blob: str, pre: Precondition) -> int:
    async with store.transaction() as tx:
        current = await tx.get_notebook(user_id)
        if pre.create:
            if current is not None:
                raise conflict(current.revision)
            if not await tx.insert_notebook(user_id, blob):
                raced = await tx.get_notebook(user_id)
                raise conflict(raced.revision if raced else 0)
            return 1
        if current is None:
            raise not_found()
        if current.revision != pre.revision:
            raise conflict(current.revision)
        return await tx.update_notebook(user_id, blob)
