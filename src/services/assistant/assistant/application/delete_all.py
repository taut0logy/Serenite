from assistant.application.ports import Store


async def delete_all(store: Store, user_id: str) -> None:
    async with store.transaction() as tx:
        await tx.wipe(user_id)
