from collections.abc import Awaitable, Callable
from datetime import UTC, date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Query, Request, Response
from fastapi.responses import JSONResponse

from diary.application.analyze_entry import analyze_entry
from diary.application.analyze_rollup import analyze_rollup
from diary.application.delete_entry import delete_entry
from diary.application.delete_everything import delete_everything
from diary.application.due_rollups import due_rollups
from diary.application.list_entries import list_entries, list_rollups
from diary.application.ports import Analyzer, DiaryError, Precondition, Store, UsageStore
from diary.application.save_entry import save_entry
from diary.application.save_rollup import save_rollup
from diary.http.deps import etag, preconditions
from diary.http.schemas import (
    AnalyzeBody,
    AnalyzeOut,
    Due,
    DuePeriod,
    Entries,
    EntryBody,
    EntryOut,
    RollupAnalyzeBody,
    RollupAnalyzeOut,
    RollupBody,
    RollupOut,
    Rollups,
    Saved,
)
from serenite_kit.body_limit import BodyLimit
from serenite_kit.jwt_verify import UserPrincipal
from serenite_kit.problems import problem
from serenite_kit.risk import detect_risk

From = Annotated[date, Query(alias='from')]
To = Annotated[date, Query(alias='to')]
Pre = Annotated[Precondition, Depends(preconditions)]


def utc_today() -> date:
    return datetime.now(UTC).date()


def create_app(
    store: Store,
    usage: UsageStore,
    analyzer: Analyzer,
    user_dep: Callable[[Request], Awaitable[UserPrincipal]],
    today: Callable[[], date] = utc_today,
) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(BodyLimit)
    router = APIRouter(prefix='/v1/diary')
    User = Annotated[UserPrincipal, Depends(user_dep)]  # noqa: N806

    @app.exception_handler(DiaryError)
    async def _diary_error(_: Request, exc: DiaryError) -> JSONResponse:
        return problem(exc.status, exc.code, **exc.extra)

    @router.put('/entries/{entry_id}')
    async def put_entry(
        entry_id: UUID, body: EntryBody, pre: Pre, user: User, response: Response
    ) -> Saved:
        revision = await save_entry(
            store, user.user_id, entry_id, body.day, body.entry, body.record, pre, today()
        )
        response.headers['ETag'] = etag(revision)
        return Saved(id=entry_id, day=body.day, revision=revision)

    @router.get('/entries')
    async def get_entries(user: User, start: From, end: To) -> Entries:
        rows = await list_entries(store, user.user_id, start, end)
        return Entries(entries=[EntryOut(**vars(r)) for r in rows])

    @router.delete('/entries/{entry_id}', status_code=204)
    async def remove_entry(entry_id: UUID, pre: Pre, user: User) -> Response:
        await delete_entry(store, user.user_id, entry_id, pre)
        return Response(status_code=204)

    @router.get('/rollups')
    async def get_rollups(user: User, start: From, end: To) -> Rollups:
        rows = await list_rollups(store, user.user_id, start, end)
        return Rollups(rollups=[RollupOut(**vars(r)) for r in rows])

    @router.get('/rollups/due')
    async def get_due(user: User, today_param: Annotated[date, Query(alias='today')]) -> Due:
        rows = await due_rollups(store, user.user_id, today_param, today())
        return Due(due=[DuePeriod(kind=k, start=s) for k, s in rows])

    @router.put('/rollups/{kind}/{start}')
    async def put_rollup(
        kind: Literal['week', 'month'],
        start: date,
        body: RollupBody,
        pre: Pre,
        user: User,
        response: Response,
    ) -> dict[str, int]:
        revision = await save_rollup(store, user.user_id, kind, start, body.blob, pre, today())
        response.headers['ETag'] = etag(revision)
        return {'revision': revision}

    @router.post('/analyze')
    async def post_analyze(body: AnalyzeBody, user: User) -> AnalyzeOut:
        now = datetime.now(UTC)
        concern, record = await analyze_entry(
            usage, analyzer, detect_risk, user.user_id, body.text, body.today, body.locale, now
        )
        return AnalyzeOut(concern=concern, record=record)

    @router.post('/rollups/analyze')
    async def post_rollup_analyze(body: RollupAnalyzeBody, user: User) -> RollupAnalyzeOut:
        record = await analyze_rollup(
            usage, analyzer, user.user_id, body.kind, body.records, body.locale, datetime.now(UTC)
        )
        return RollupAnalyzeOut(record=record)

    @router.delete('', status_code=204)
    async def remove_all(user: User) -> Response:
        await delete_everything(store, user.user_id)
        return Response(status_code=204)

    app.include_router(router)
    return app
