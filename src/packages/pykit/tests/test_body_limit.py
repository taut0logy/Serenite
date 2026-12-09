from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient

from serenite_kit.body_limit import BodyLimit

ran: list[int] = []


def build() -> Any:
    app = FastAPI()

    @app.post('/x')
    async def x(body: dict[str, str]) -> dict[str, str]:
        ran.append(1)
        return body

    return BodyLimit(app, max_bytes=100)


def test_content_length_over_the_limit_is_413_without_running_the_route() -> None:
    ran.clear()
    res = TestClient(build()).post('/x', json={'a': 'b' * 200})
    assert res.status_code == 413
    assert res.headers['content-type'].startswith('application/problem+json')
    assert res.json()['code'] == 'request.too_large'
    assert not ran


async def test_chunked_body_over_the_limit_is_413_without_running_the_route() -> None:
    ran.clear()
    chunks = [b'{"a":"', b'x' * 60, b'x' * 60, b'"}']
    sent: list[dict[str, Any]] = []

    async def receive() -> dict[str, Any]:
        if chunks:
            return {'type': 'http.request', 'body': chunks.pop(0), 'more_body': bool(chunks)}
        return {'type': 'http.disconnect'}

    async def send(message: dict[str, Any]) -> None:
        sent.append(message)

    scope = {
        'type': 'http',
        'method': 'POST',
        'path': '/x',
        'raw_path': b'/x',
        'query_string': b'',
        'root_path': '',
        'scheme': 'http',
        'http_version': '1.1',
        'headers': [(b'content-type', b'application/json'), (b'transfer-encoding', b'chunked')],
        'server': ('t', 80),
        'client': ('c', 1),
    }
    await build()(scope, receive, send)
    assert [m['status'] for m in sent if m['type'] == 'http.response.start'] == [413]
    assert not ran
