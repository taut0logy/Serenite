from datetime import date

from openai import AsyncOpenAI, OpenAIError
from openai.types.chat import ChatCompletionMessageParam
from pydantic import ValidationError

from diary.application.ports import AnalyzerUnavailable, Locale
from diary.domain.periods import Kind
from diary.domain.record import Record
from diary.infrastructure.prompt import entry_messages, rollup_messages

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
        for _ in range(2):
            try:
                reply = await self._client.chat.completions.create(
                    model=self._model,
                    messages=messages,
                    response_format={'type': 'json_object'},
                    temperature=0.3,
                )
            except OpenAIError:
                break
            try:
                return Record.model_validate_json(reply.choices[0].message.content or '')
            except (ValidationError, IndexError, TypeError, AttributeError):
                continue
        raise AnalyzerUnavailable from None
