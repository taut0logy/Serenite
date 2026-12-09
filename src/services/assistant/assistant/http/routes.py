from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Path, Request, Response
from fastapi.responses import JSONResponse

from assistant.application.contacts import Contacts
from assistant.application.conversations import (
    load_turns,
    recent_conversations,
    remove_conversation,
    save_turn,
    start_conversation,
)
from assistant.application.delete_all import delete_all
from assistant.application.memory_pass import MemoryDeps
from assistant.application.notebook import load_notebook, save_notebook
from assistant.application.ports import AssistantError, Precondition, Store, UsageStore
from assistant.application.rule_sets import RuleCache, RuleStore
from assistant.application.save_persona import load_persona, save_persona
from assistant.domain.limits import SEQ_MAX
from assistant.domain.persona import PersonaSettings
from assistant.http.admin_routes import admin_router
from assistant.http.contact_routes import contact_router
from assistant.http.deps import etag, preconditions
from assistant.http.live_socket import LiveDeps, register_live
from assistant.http.memory_routes import memory_router
from assistant.http.schemas import (
    ConversationOut,
    Conversations,
    Created,
    NotebookBody,
    NotebookOut,
    Revision,
    TurnBody,
    TurnOut,
    Turns,
)
from serenite_kit.body_limit import BodyLimit
from serenite_kit.jwt_verify import UserPrincipal
from serenite_kit.problems import problem

Pre = Annotated[Precondition, Depends(preconditions)]
Seq = Annotated[int, Path(ge=0, le=SEQ_MAX)]


def create_app(
    store: Store,
    user_dep: Callable[[Request], Awaitable[UserPrincipal]],
    rules: RuleStore,
    cache: RuleCache,
    live: LiveDeps | None = None,
    memory: MemoryDeps | None = None,
    contacts: Contacts | None = None,
    *,
    usage: UsageStore,
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(BodyLimit)
    router = APIRouter(prefix='/v1/assistant')
    User = Annotated[UserPrincipal, Depends(user_dep)]  # noqa: N806

    @app.exception_handler(AssistantError)
    async def _assistant_error(_: Request, exc: AssistantError) -> JSONResponse:
        return problem(exc.status, exc.code, **exc.extra)

    @router.get('/persona')
    async def get_persona(user: User) -> PersonaSettings:
        persona = await load_persona(store, user.user_id)
        return PersonaSettings(**persona.model_dump(exclude={'previousName', 'renamedAt'}))

    @router.put('/persona')
    async def put_persona(body: PersonaSettings, user: User) -> PersonaSettings:
        saved = await save_persona(store, usage, user.user_id, body, datetime.now(UTC))
        return PersonaSettings(**saved.model_dump(exclude={'previousName', 'renamedAt'}))

    @router.get('/notebook')
    async def get_notebook(user: User, response: Response) -> NotebookOut:
        row = await load_notebook(store, user.user_id)
        response.headers['ETag'] = etag(row.revision)
        return NotebookOut(blob=row.blob, revision=row.revision)

    @router.put('/notebook')
    async def put_notebook(
        body: NotebookBody, pre: Pre, user: User, response: Response
    ) -> Revision:
        revision = await save_notebook(store, user.user_id, body.blob, pre)
        response.headers['ETag'] = etag(revision)
        return Revision(revision=revision)

    @router.post('/conversations', status_code=201)
    async def post_conversation(user: User) -> Created:
        return Created(id=await start_conversation(store, usage, user.user_id))

    @router.get('/conversations')
    async def get_conversations(user: User, since: datetime | None = None) -> Conversations:
        rows = await recent_conversations(store, user.user_id, since, datetime.now(UTC))
        return Conversations(conversations=[ConversationOut(**vars(r)) for r in rows])

    @router.put('/conversations/{conversation_id}/turns/{seq}', status_code=204)
    async def put_turn(conversation_id: UUID, seq: Seq, body: TurnBody, user: User) -> Response:
        await save_turn(store, user.user_id, conversation_id, seq, body.blob)
        return Response(status_code=204)

    @router.get('/conversations/{conversation_id}/turns')
    async def get_turns(conversation_id: UUID, user: User) -> Turns:
        rows = await load_turns(store, user.user_id, conversation_id)
        return Turns(turns=[TurnOut(seq=r.seq, blob=r.blob) for r in rows])

    @router.delete('/conversations/{conversation_id}', status_code=204)
    async def delete_conversation(conversation_id: UUID, user: User) -> Response:
        await remove_conversation(store, user.user_id, conversation_id)
        return Response(status_code=204)

    @router.delete('', status_code=204)
    async def remove_all(user: User) -> Response:
        await delete_all(store, user.user_id)
        return Response(status_code=204)

    app.include_router(router)
    app.include_router(admin_router(rules, cache, user_dep))
    if memory:
        app.include_router(memory_router(memory, user_dep))
    if contacts:
        app.include_router(contact_router(contacts, store, user_dep))
    if live:
        register_live(app, live)
    return app
