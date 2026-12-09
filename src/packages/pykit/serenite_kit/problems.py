from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

PROBLEM_JSON = 'application/problem+json'


class AppError(Exception):
    def __init__(self, code: str, status: int, detail: str | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.status = status
        self.detail = detail


def _title(status: int) -> str:
    try:
        return HTTPStatus(status).phrase
    except ValueError:
        return 'Error'


def problem(status: int, code: str, **extra: object) -> JSONResponse:
    body = {'type': 'about:blank', 'title': _title(status), 'status': status, 'code': code}
    return JSONResponse({**body, **extra}, status_code=status, media_type=PROBLEM_JSON)


def install_problems(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError) -> JSONResponse:
        return problem(exc.status, exc.code, **({'detail': exc.detail} if exc.detail else {}))

    @app.exception_handler(RequestValidationError)
    async def _invalid(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{'loc': list(e['loc']), 'type': e['type']} for e in exc.errors()]
        return problem(422, 'request.invalid', errors=errors)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return problem(exc.status_code, 'request.invalid' if exc.status_code < 500 else 'internal')

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, __: Exception) -> JSONResponse:
        return problem(500, 'internal')
