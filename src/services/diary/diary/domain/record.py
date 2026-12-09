from datetime import date
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator, Field

from diary.domain.mood import Mood

MAX_LISTED = 5


def _themes(value: Any) -> Any:
    if not isinstance(value, list):
        return value
    seen = dict.fromkeys(v.strip().lower() if isinstance(v, str) else v for v in value)
    return list(seen)[:MAX_LISTED]


def _first(value: Any) -> Any:
    return value[:MAX_LISTED] if isinstance(value, list) else value


class Plan(BaseModel):
    text: str = Field(min_length=1, max_length=120)
    on: date | None = None


class Record(BaseModel):
    summary: str = Field(min_length=1, max_length=280)
    mood: Mood | None = None
    themes: Annotated[
        list[Annotated[str, Field(min_length=1, max_length=32)]], BeforeValidator(_themes)
    ] = Field(default_factory=list, max_length=MAX_LISTED)
    plans: Annotated[list[Plan], BeforeValidator(_first)] = Field(
        default_factory=list, max_length=MAX_LISTED
    )


Rollup = Record
