from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from assistant.application.rule_sets import RuleCache, RuleSetRow, RuleStore, sign_off
from assistant.domain.levels import Rule
from serenite_kit.app import require_admin, require_fresh
from serenite_kit.jwt_verify import UserPrincipal

Pattern = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
EntryId = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class EntryIn(BaseModel):
    model_config = ConfigDict(extra='forbid')

    id: EntryId
    level: Literal[1, 2, 3]
    lang: Literal['bn', 'en']
    pattern: Pattern


class DraftBody(BaseModel):
    model_config = ConfigDict(extra='forbid')

    entries: Annotated[list[EntryIn], Field(min_length=1, max_length=500)]


class RuleSetOut(BaseModel):
    version: int
    status: Literal['draft', 'active', 'retired']
    entries: list[EntryIn]
    createdBy: str
    createdAt: datetime
    signedBy: str | None
    signedAt: datetime | None


class RuleSets(BaseModel):
    ruleSets: list[RuleSetOut]


class Version(BaseModel):
    version: int


def _out(row: RuleSetRow) -> RuleSetOut:
    entries = [EntryIn(id=e.id, level=e.level, lang=e.lang, pattern=e.pattern) for e in row.entries]  # type: ignore[arg-type]
    return RuleSetOut(
        version=row.version,
        status=row.status,  # type: ignore[arg-type]
        entries=entries,
        createdBy=row.createdBy,
        createdAt=row.createdAt,
        signedBy=row.signedBy,
        signedAt=row.signedAt,
    )


def admin_router(
    store: RuleStore, cache: RuleCache, user_dep: Callable[[Request], Awaitable[UserPrincipal]]
) -> APIRouter:
    admin_dep = require_admin(user_dep)
    Admin = Annotated[UserPrincipal, Depends(admin_dep)]  # noqa: N806
    Fresh = Annotated[UserPrincipal, Depends(require_fresh(admin_dep))]  # noqa: N806
    router = APIRouter(prefix='/v1/assistant/admin/rule-sets')

    @router.get('')
    async def list_rule_sets(_: Admin) -> RuleSets:
        return RuleSets(ruleSets=[_out(r) for r in await store.list_sets()])

    @router.post('', status_code=201)
    async def create_rule_set(body: DraftBody, user: Admin, request: Request) -> Version:
        entries = [Rule(e.id, e.level, e.lang, e.pattern, False) for e in body.entries]
        version = await store.create_draft(entries, user.user_id, request.state.request_id)
        return Version(version=version)

    @router.post('/{version}/sign-off', status_code=204)
    async def sign_off_rule_set(
        version: Annotated[int, Path(ge=1)], user: Fresh, request: Request
    ) -> Response:
        await sign_off(store, cache, version, user.user_id, request.state.request_id)
        return Response(status_code=204)

    return router
