from collections.abc import Callable
from datetime import date, datetime

from diary.application.ports import Analyzer, AnalyzerUnavailable, Locale, UsageStore
from diary.application.take_budget import take_budget
from diary.domain.record import Record


async def analyze_entry(
    usage: UsageStore,
    analyzer: Analyzer,
    detect_risk: Callable[[str], bool],
    user_id: str,
    text: str,
    today: date,
    locale: Locale,
    now: datetime,
) -> tuple[bool, Record | None]:
    await take_budget(usage, user_id, now)
    concern = detect_risk(text)
    try:
        return concern, await analyzer.entry(text, today, locale)
    except AnalyzerUnavailable:
        return concern, None
