import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from serenite_kit.app import install_access_log
from serenite_kit.logs import JsonFormatter, get_logger
from serenite_kit.problems import AppError, install_problems


class Body(BaseModel):
    text: str = Field(max_length=5)


def build() -> FastAPI:
    app = FastAPI()
    install_problems(app)
    install_access_log(app)

    @app.post('/v1/things')
    async def post(body: Body) -> None:
        return None

    @app.get('/v1/boom')
    async def boom() -> None:
        raise AppError('thing.gone', 404, 'nope')

    return app


def test_validation_problem_and_logs_never_echo_input(caplog) -> None:  # type: ignore[no-untyped-def]
    log = get_logger()
    log.propagate = True
    caplog.set_level(logging.INFO)
    res = TestClient(build()).post('/v1/things?q=SECRET-MARKER', json={'text': 'SECRET-MARKER'})
    assert res.status_code == 422
    assert res.headers['content-type'].startswith('application/problem+json')
    body = res.json()
    assert body['code'] == 'request.invalid'
    assert body['errors'] == [{'loc': ['body', 'text'], 'type': 'string_too_long'}]
    assert 'SECRET-MARKER' not in res.text
    lines = [JsonFormatter().format(r) for r in caplog.records if r.name == 'serenite']
    assert lines and all('SECRET-MARKER' not in line for line in lines)
    assert '"route": "/v1/things"' in lines[-1]


def test_app_error_shape() -> None:
    res = TestClient(build()).get('/v1/boom')
    assert res.status_code == 404
    assert res.json() == {
        'type': 'about:blank',
        'title': 'Not Found',
        'status': 404,
        'code': 'thing.gone',
        'detail': 'nope',
    }
