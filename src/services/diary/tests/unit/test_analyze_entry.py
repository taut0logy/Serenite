from datetime import UTC, date, datetime
from typing import Any

import pytest

from diary.application.analyze_entry import analyze_entry
from diary.application.ports import AnalyzerUnavailable, DiaryError
from diary.domain.record import Record

NOW = datetime(2026, 12, 9, 10, tzinfo=UTC)
CALLS: list[str] = []


class Usage:
    def __init__(self, ok: bool = True) -> None:
        self.ok = ok

    async def take(self, user_id: str, now: datetime) -> bool:
        CALLS.append('budget')
        return self.ok


class Analyzer:
    def __init__(self, fail: bool = False) -> None:
        self.fail = fail

    async def entry(self, *args: Any) -> Record:
        CALLS.append('analyzer')
        if self.fail:
            raise AnalyzerUnavailable
        return Record(summary='s')


def risk(text: str) -> bool:
    CALLS.append('risk')
    return True


async def run(usage: Usage, analyzer: Analyzer) -> Any:
    CALLS.clear()
    return await analyze_entry(usage, analyzer, risk, 'u', 'text', date(2026, 12, 9), 'en', NOW)  # type: ignore[arg-type]


async def test_risk_runs_before_the_analyzer() -> None:
    concern, record = await run(Usage(), Analyzer())
    assert CALLS == ['risk', 'budget', 'analyzer'] and concern and record


async def test_unavailable_analyzer_still_returns_concern() -> None:
    assert await run(Usage(), Analyzer(fail=True)) == (True, None)


async def test_exhausted_budget_still_reports_concern_and_skips_the_analyzer() -> None:
    with pytest.raises(DiaryError) as e:
        await run(Usage(ok=False), Analyzer())
    assert (e.value.code, e.value.status) == ('diary.rate_limited', 429)
    assert e.value.extra == {'concern': True}
    assert CALLS == ['risk', 'budget']
