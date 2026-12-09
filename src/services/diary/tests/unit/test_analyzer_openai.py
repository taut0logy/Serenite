import json
from collections.abc import Callable
from datetime import date

import httpx2
import pytest
from openai import AsyncOpenAI

from diary.application.ports import AnalyzerUnavailable
from diary.infrastructure.analyzer_openai import OpenAiAnalyzer

GOOD = json.dumps({'summary': 'Slept badly', 'mood': 'low', 'themes': ['sleep'], 'plans': []})


def analyzer(handler: Callable[[httpx2.Request], httpx2.Response]) -> OpenAiAnalyzer:
    client = AsyncOpenAI(
        api_key='k',
        base_url='http://llm.test/v1',
        http_client=httpx2.AsyncClient(transport=httpx2.MockTransport(handler)),
    )
    return OpenAiAnalyzer(client, 'm')


def reply(content: str) -> httpx2.Response:
    body = {
        'id': 'x',
        'object': 'chat.completion',
        'created': 0,
        'model': 'm',
        'choices': [
            {
                'index': 0,
                'finish_reason': 'stop',
                'message': {'role': 'assistant', 'content': content},
            }
        ],
    }
    return httpx2.Response(200, json=body)


async def ask(a: OpenAiAnalyzer):  # type: ignore[no-untyped-def]
    return await a.entry('text', date(2026, 12, 9), 'en')


async def test_valid_json_becomes_a_record() -> None:
    sent: list[dict[str, object]] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        sent.append(json.loads(request.content))
        return reply(GOOD)

    record = await ask(analyzer(handler))
    assert record.mood == 'low' and record.themes == ['sleep']
    assert sent[0]['response_format'] == {'type': 'json_object'} and sent[0]['temperature'] == 0.3


async def test_malformed_output_is_retried_once() -> None:
    answers = iter(['not json', GOOD])
    record = await ask(analyzer(lambda r: reply(next(answers))))
    assert record.summary == 'Slept badly'


async def test_malformed_twice_is_unavailable() -> None:
    with pytest.raises(AnalyzerUnavailable):
        await ask(analyzer(lambda r: reply('{"summary": ""}')))


async def test_timeout_is_unavailable_without_retry() -> None:
    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        raise httpx2.ReadTimeout('slow')

    with pytest.raises(AnalyzerUnavailable):
        await ask(analyzer(handler))
    assert calls == 1
