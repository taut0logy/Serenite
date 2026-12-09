from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Literal, Protocol
from uuid import UUID

from diary.domain.periods import Kind
from diary.domain.record import Record

Locale = Literal['en', 'bn']


class DiaryError(Exception):
    def __init__(self, code: str, status: int, **extra: Any) -> None:
        super().__init__(code)
        self.code = code
        self.status = status
        self.extra = extra


def conflict(revision: int) -> DiaryError:
    return DiaryError('diary.revision_conflict', 412, revision=revision)


def not_found() -> DiaryError:
    return DiaryError('diary.not_found', 404)


@dataclass(frozen=True)
class Precondition:
    create: bool = False
    revision: int | None = None


@dataclass(frozen=True)
class EntryRow:
    id: UUID
    day: date
    revision: int
    entry: str
    record: str | None


@dataclass(frozen=True)
class RollupRow:
    kind: Kind
    start: date
    revision: int
    blob: str
    stale: bool = field(default=False)


class Tx(Protocol):
    async def get_entry(self, user_id: str, entry_id: UUID) -> EntryRow | None: ...
    async def insert_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: str | None
    ) -> bool: ...
    async def update_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: str | None
    ) -> int: ...
    async def delete_entry(self, user_id: str, entry_id: UUID) -> None: ...
    async def list_entries(self, user_id: str, start: date, end: date) -> list[EntryRow]: ...
    async def has_entries(self, user_id: str, start: date, end: date) -> bool: ...
    async def refresh_period(self, user_id: str, kind: Kind, start: date, end: date) -> None: ...
    async def get_rollup(self, user_id: str, kind: Kind, start: date) -> RollupRow | None: ...
    async def insert_rollup(self, user_id: str, kind: Kind, start: date, blob: str) -> bool: ...
    async def update_rollup(self, user_id: str, kind: Kind, start: date, blob: str) -> int: ...
    async def list_rollups(self, user_id: str, start: date, end: date) -> list[RollupRow]: ...
    async def unrolled_periods(
        self, user_id: str, up_to: date, limit: int
    ) -> list[tuple[Kind, date]]: ...
    async def enqueue_saved(self, user_id: str, day: date, revision: int) -> None: ...
    async def delete_all(self, user_id: str) -> None: ...
    async def delete_usage(self, user_id: str) -> None: ...


class Store(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[Tx]: ...


class AnalyzerUnavailable(Exception):
    pass


class Analyzer(Protocol):
    async def entry(self, text: str, today: date, locale: Locale) -> Record: ...
    async def rollup(self, kind: Kind, records: list[Record], locale: Locale) -> Record: ...


class UsageStore(Protocol):
    async def take(self, user_id: str, now: datetime) -> bool: ...
