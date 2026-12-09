from datetime import datetime

from assistant.application.ports import AssistantError, UsageStore
from assistant.domain.limits import MEMORY_PER_DAY, TEXT_PER_DAY, TEXT_PER_HOUR


def _limited() -> AssistantError:
    return AssistantError('assistant.rate_limited', 429)


async def spend_text_turn(usage: UsageStore, user_id: str, now: datetime) -> None:
    if await usage.bump(user_id, 'text_hour', now.strftime('%Y%m%d%H')) > TEXT_PER_HOUR:
        raise _limited()
    if await usage.bump(user_id, 'text_day', now.strftime('%Y%m%d')) > TEXT_PER_DAY:
        raise _limited()


async def spend_memory_pass(usage: UsageStore, user_id: str, now: datetime) -> None:
    if await usage.bump(user_id, 'memory_day', now.strftime('%Y%m%d')) > MEMORY_PER_DAY:
        raise _limited()
