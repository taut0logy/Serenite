import asyncio
from collections.abc import AsyncGenerator

from assistant.domain.context_budget import Message
from assistant.infrastructure.prompts import MEMORY_HEAD

HANG = '[fake:hang]'
TAG = '[fake:tag='
JUNK = '[fake:junk]'
NO_OPS = '[fake:ops=none]'
OPS = '{"ops":[{"op":"add","kind":"helps","text":"Walking helps."}],"referenced":[]}'
NONE = '{"ops":[{"op":"none"}],"referenced":[]}'


class FakeChat:
    async def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]:
        text = messages[-1].text
        if system.startswith(MEMORY_HEAD):
            yield 'not json' if JUNK in text else NONE if NO_OPS in text else OPS
            return
        if HANG in text:
            await asyncio.Event().wait()
        start = text.find(TAG)
        tag = text[start + len(TAG) : text.find(']', start)] if start >= 0 else 'warm'
        yield f'[{tag}] '
        for word in ('I', 'hear', 'you.', 'Tell', 'me', 'more.'):
            yield f'{word} '
