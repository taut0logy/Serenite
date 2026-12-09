from datetime import datetime

from diary.application.ports import Analyzer, AnalyzerUnavailable, Locale, UsageStore
from diary.application.take_budget import take_budget
from diary.domain.periods import Kind
from diary.domain.record import Record


async def analyze_rollup(
    usage: UsageStore,
    analyzer: Analyzer,
    user_id: str,
    kind: Kind,
    records: list[Record],
    locale: Locale,
    now: datetime,
) -> Record | None:
    await take_budget(usage, user_id, now)
    try:
        return await analyzer.rollup(kind, records, locale)
    except AnalyzerUnavailable:
        return None
