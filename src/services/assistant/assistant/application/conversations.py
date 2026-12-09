from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from assistant.application.ports import (
    AssistantError,
    ConversationRow,
    Store,
    TurnRow,
    UsageStore,
    not_found,
)
from assistant.application.usage_limits import spend_conversation
from assistant.domain.limits import RETENTION_DAYS


async def start_conversation(store: Store, usage: UsageStore, user_id: str) -> UUID:
    await spend_conversation(usage, user_id, datetime.now(UTC))
    conversation_id = uuid4()
    async with store.transaction() as tx:
        await tx.create_conversation(user_id, conversation_id)
    return conversation_id


async def recent_conversations(
    store: Store, user_id: str, since: datetime | None, now: datetime
) -> list[ConversationRow]:
    floor = now - timedelta(days=RETENTION_DAYS)
    async with store.transaction() as tx:
        return await tx.list_conversations(user_id, since or floor, floor)


async def save_turn(store: Store, user_id: str, conversation_id: UUID, seq: int, blob: str) -> None:
    async with store.transaction() as tx:
        if not await tx.owns_conversation(user_id, conversation_id):
            raise not_found()
        if not await tx.insert_turn(conversation_id, seq, blob):
            raise AssistantError('assistant.turn_exists', 409)


async def load_turns(store: Store, user_id: str, conversation_id: UUID) -> list[TurnRow]:
    async with store.transaction() as tx:
        if not await tx.owns_conversation(user_id, conversation_id):
            raise not_found()
        return await tx.list_turns(conversation_id)


async def remove_conversation(store: Store, user_id: str, conversation_id: UUID) -> None:
    async with store.transaction() as tx:
        await tx.delete_conversation(user_id, conversation_id)


async def sweep_conversations(store: Store, now: datetime) -> int:
    async with store.transaction() as tx:
        return await tx.delete_older(now - timedelta(days=RETENTION_DAYS))
