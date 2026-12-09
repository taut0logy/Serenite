import logging
import os
from collections.abc import AsyncGenerator, Awaitable, Callable
from typing import Any, cast

from openai import AsyncOpenAI

from assistant.domain.context_budget import Message

TIMEOUT_S = 60
TEMPERATURE = 0.6


class OpenAiChat:
    def __init__(self, client: AsyncOpenAI, model: str) -> None:
        self._client = client.with_options(timeout=TIMEOUT_S, max_retries=0)
        self._model = model

    async def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]:
        wire = [{'role': 'system', 'content': system}]
        wire += [{'role': m.role, 'content': m.text} for m in messages]
        reply = await self._client.chat.completions.create(
            model=self._model,
            messages=cast(Any, wire),
            stream=True,
            temperature=TEMPERATURE,
        )
        try:
            async for chunk in reply:
                piece = chunk.choices[0].delta.content if chunk.choices else None
                if piece:
                    yield piece
        finally:
            await reply.close()


def build_chat(
    base_url: str, api_key: str, model: str
) -> tuple[OpenAiChat, Callable[[], Awaitable[None]]]:
    os.environ.pop('OPENAI_LOG', None)
    for name in ('openai', 'httpx', 'httpcore'):
        logging.getLogger(name).setLevel(logging.WARNING)
    client = AsyncOpenAI(base_url=base_url, api_key=api_key)
    return OpenAiChat(client, model), client.close
