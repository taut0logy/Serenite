import logging
from collections.abc import Awaitable, Callable
from datetime import date

from openai import AsyncOpenAI, OpenAIError
from openai.types.chat import ChatCompletionMessageParam
from pydantic import ValidationError

from diary.application.ports import AnalyzerUnavailable, Locale
from diary.domain.periods import Kind
from diary.domain.record import Record
from diary.infrastructure.prompt import entry_messages, rollup_messages
from serenite_kit.logs import get_logger

TIMEOUT = 20


class OpenAiAnalyzer:
    def __init__(self, client: AsyncOpenAI, model: str) -> None:
        self._client = client.with_options(timeout=TIMEOUT, max_retries=0)
        self._model = model

    async def entry(self, text: str, today: date, locale: Locale) -> Record:
        return await self._ask(entry_messages(text, today, locale))

    async def rollup(self, kind: Kind, records: list[Record], locale: Locale) -> Record:
        return await self._ask(rollup_messages(kind, records, locale))

    async def _ask(self, messages: list[ChatCompletionMessageParam]) -> Record:
        failure: Exception | None = None
        for _ in range(2):
            try:
                reply = await self._client.chat.completions.create(
                    model=self._model,
                    messages=messages,
                    response_format={'type': 'json_object'},
                    temperature=0.3,
                )
            except OpenAIError as exc:
                failure = exc
                break
            try:
                return Record.model_validate_json(reply.choices[0].message.content or '')
            except (ValidationError, IndexError, TypeError, AttributeError) as exc:
                failure = exc
        get_logger().warning('analyzer failed', extra={'error': type(failure).__name__})
        raise AnalyzerUnavailable from None


def build_openai(
    base_url: str, api_key: str, model: str
) -> tuple[OpenAiAnalyzer, Callable[[], Awaitable[None]]]:
    # The SDK may log request bodies (the diary text) at debug level.
    for name in ('openai', 'httpx', 'httpcore'):
        logging.getLogger(name).setLevel(logging.WARNING)
    client = AsyncOpenAI(base_url=base_url, api_key=api_key)
    return OpenAiAnalyzer(client, model), client.close
