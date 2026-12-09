from collections.abc import Callable
from datetime import date, datetime

from diary.application.ports import Analyzer, AnalyzerUnavailable, DiaryError, Locale, UsageStore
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
    # Risk first: someone over the budget still sees the crisis panel.
    concern = detect_risk(text)
    if not await usage.take(user_id, now):
        raise DiaryError('diary.rate_limited', 429, concern=concern)
    try:
        return concern, await analyzer.entry(text, today, locale)
    except AnalyzerUnavailable:
        return concern, None
