from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from pydantic import Field

from assistant.application.memory_pass import MemoryDeps, run_memory_pass
from assistant.domain.context_budget import Message
from assistant.domain.limits import TURN_TEXT_MAX
from assistant.domain.notebook_ops import Notebook
from assistant.http.schemas import Strict
from serenite_kit.jwt_verify import UserPrincipal

TRANSCRIPT_MAX = 400


class Line(Strict):
    role: Annotated[str, Field(pattern='^(user|assistant)$')]
    text: Annotated[str, Field(max_length=TURN_TEXT_MAX)]


class PassBody(Strict):
    conversationId: UUID
    transcript: Annotated[list[Line], Field(max_length=TRANSCRIPT_MAX)]
    notebook: Notebook


class PassOut(Strict):
    notebook: Notebook


def memory_router(
    deps: MemoryDeps, user_dep: Callable[[Request], Awaitable[UserPrincipal]]
) -> APIRouter:
    router = APIRouter(prefix='/v1/assistant')
    User = Annotated[UserPrincipal, Depends(user_dep)]  # noqa: N806

    @router.post('/memory/pass')
    async def memory_pass(body: PassBody, user: User) -> PassOut:
        transcript = [Message(role=m.role, text=m.text) for m in body.transcript]
        notebook = await run_memory_pass(
            deps, user.user_id, body.conversationId, transcript, body.notebook
        )
        return PassOut(notebook=notebook)

    return router
