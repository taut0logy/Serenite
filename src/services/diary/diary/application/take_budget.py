from datetime import datetime

from diary.application.ports import DiaryError, UsageStore


async def take_budget(usage: UsageStore, user_id: str, now: datetime) -> None:
    if not await usage.take(user_id, now):
        raise DiaryError('diary.rate_limited', 429)
