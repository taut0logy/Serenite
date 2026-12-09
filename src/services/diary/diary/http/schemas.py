from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from diary.application.ports import Locale
from diary.domain.limits import (
    ANALYZE_TEXT_MAX,
    ENTRY_MAX,
    RECORD_MAX,
    ROLLUP_MAX,
    ROLLUP_RECORDS_MAX,
)
from diary.domain.periods import Kind
from diary.domain.record import Record


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


class EntryBody(Strict):
    day: date
    entry: str = Field(min_length=1, max_length=ENTRY_MAX)
    record: str | None = Field(max_length=RECORD_MAX)


class RollupBody(Strict):
    blob: str = Field(min_length=1, max_length=ROLLUP_MAX)


class Saved(Strict):
    id: UUID
    day: date
    revision: int


class EntryOut(Strict):
    id: UUID
    day: date
    revision: int
    entry: str
    record: str | None


class Entries(Strict):
    entries: list[EntryOut]


class RollupOut(Strict):
    kind: str
    start: date
    revision: int
    blob: str
    stale: bool


class Rollups(Strict):
    rollups: list[RollupOut]


class DuePeriod(Strict):
    kind: str
    start: date


class Due(Strict):
    due: list[DuePeriod]


class AnalyzeBody(Strict):
    text: str = Field(min_length=1, max_length=ANALYZE_TEXT_MAX)
    today: date
    locale: Locale


class AnalyzeOut(Strict):
    concern: bool
    record: Record | None


class RollupAnalyzeBody(Strict):
    kind: Kind
    records: list[Record] = Field(min_length=1, max_length=ROLLUP_RECORDS_MAX)
    locale: Locale


class RollupAnalyzeOut(Strict):
    record: Record | None
