from diary.application.ports import Tx


async def purge_user(tx: Tx, user_id: str) -> None:
    await tx.delete_all(user_id)
    await tx.delete_usage(user_id)
