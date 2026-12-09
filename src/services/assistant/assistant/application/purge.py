from assistant.application.ports import Tx


async def purge_user(tx: Tx, user_id: str) -> None:
    await tx.wipe(user_id)
    await tx.erase_kept(user_id)
