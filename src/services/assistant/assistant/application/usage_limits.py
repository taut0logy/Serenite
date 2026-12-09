from datetime import datetime

from assistant.application.ports import AssistantError, UsageStore
from assistant.domain.limits import (
    CONVERSATIONS_PER_DAY,
    MEMORY_PER_DAY,
    PCM_BYTES_PER_MINUTE,
    RENAMES_PER_DAY,
    TEXT_PER_DAY,
    TEXT_PER_HOUR,
    VOICE_MINUTES_PER_DAY,
)


def _limited() -> AssistantError:
    return AssistantError('assistant.rate_limited', 429)


async def spend_text_turn(usage: UsageStore, user_id: str, now: datetime) -> None:
    if await usage.bump(user_id, 'text_hour', now.strftime('%Y%m%d%H')) > TEXT_PER_HOUR:
        raise _limited()
    if await usage.bump(user_id, 'text_day', now.strftime('%Y%m%d')) > TEXT_PER_DAY:
        raise _limited()


async def spend_conversation(usage: UsageStore, user_id: str, now: datetime) -> None:
    if (
        await usage.bump(user_id, 'conversation_day', now.strftime('%Y%m%d'))
        > CONVERSATIONS_PER_DAY
    ):
        raise _limited()


async def spend_memory_pass(usage: UsageStore, user_id: str, now: datetime) -> None:
    if await usage.bump(user_id, 'memory_day', now.strftime('%Y%m%d')) > MEMORY_PER_DAY:
        raise _limited()


class VoiceMeter:
    def __init__(self, usage: UsageStore, user_id: str) -> None:
        self._usage, self._user_id = usage, user_id
        self._bytes = 0
        self._minutes = 0

    async def spend(self, pcm: bytes, now: datetime) -> None:
        self._bytes += len(pcm)
        while self._minutes * PCM_BYTES_PER_MINUTE < self._bytes:
            self._minutes += 1
            bucket = now.strftime('%Y%m%d')
            if await self._usage.bump(self._user_id, 'voice_day', bucket) > VOICE_MINUTES_PER_DAY:
                raise _limited()


async def spend_rename(usage: UsageStore, user_id: str, now: datetime) -> None:
    if await usage.bump(user_id, 'rename_day', now.strftime('%Y%m%d')) > RENAMES_PER_DAY:
        raise AssistantError('assistant.rename_limit', 429)
