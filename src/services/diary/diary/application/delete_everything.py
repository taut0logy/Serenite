from diary.application.ports import Store


async def delete_everything(store: Store, user_id: str) -> None:
    async with store.transaction() as tx:
        await tx.delete_all(user_id)
