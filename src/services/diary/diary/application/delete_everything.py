from diary.application.ports import Store
from diary.application.purge_user import purge_user


async def delete_everything(store: Store, user_id: str) -> None:
    async with store.transaction() as tx:
        await purge_user(tx, user_id)
