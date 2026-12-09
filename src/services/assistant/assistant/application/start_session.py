from uuid import UUID

from assistant.application.ports import Store, not_found
from assistant.application.run_turn import Session
from assistant.domain.context_budget import Context


async def start_session(
    store: Store, user_id: str, conversation_id: UUID, context: Context
) -> Session:
    async with store.transaction() as tx:
        persona = await tx.get_persona(user_id)
        if persona is None or not await tx.owns_conversation(user_id, conversation_id):
            raise not_found()
        await tx.set_pending(conversation_id, True)
    if not persona.diaryLink:
        context = context.model_copy(update={'diary': None})
    return Session(user_id, conversation_id, persona, context)
