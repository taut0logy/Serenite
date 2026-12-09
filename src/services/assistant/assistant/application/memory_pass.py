import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from assistant.application.ports import (
    AssistantError,
    ChatModel,
    Prompts,
    Store,
    UsageStore,
    not_found,
)
from assistant.application.usage_limits import spend_memory_pass
from assistant.domain.context_budget import Message
from assistant.domain.notebook_ops import Notebook, apply_ops, parse_ops

MODEL_TIMEOUT_S = 60


@dataclass(frozen=True)
class MemoryDeps:
    store: Store
    model: ChatModel
    prompts: Prompts
    usage: UsageStore
    clock: Callable[[], datetime] = lambda: datetime.now(UTC)


async def _collect(deps: MemoryDeps, transcript: list[Message], notebook: Notebook) -> str:
    chunks = deps.model.stream(
        deps.prompts.memory_system(), deps.prompts.memory_turns(transcript, notebook)
    )
    async with asyncio.timeout(MODEL_TIMEOUT_S):
        return ''.join([piece async for piece in chunks])


async def run_memory_pass(
    deps: MemoryDeps,
    user_id: str,
    conversation_id: UUID,
    transcript: list[Message],
    notebook: Notebook,
) -> Notebook:
    now = deps.clock()
    async with deps.store.transaction() as tx:
        if not await tx.owns_conversation(user_id, conversation_id):
            raise not_found()
    result = notebook
    if any(m.role == 'user' for m in transcript):
        await spend_memory_pass(deps.usage, user_id, now)
        try:
            ops, referenced = parse_ops(await _collect(deps, transcript, notebook))
        except Exception:
            raise AssistantError('assistant.model_unavailable', 502) from None
        result = apply_ops(notebook, ops, referenced, now.date())
    async with deps.store.transaction() as tx:
        await tx.lock_memory(user_id)
        if not await tx.owns_conversation(user_id, conversation_id):
            raise not_found()
        await tx.set_pending(conversation_id, False)
    return result
