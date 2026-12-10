import asyncio
import contextlib
import re
import signal
import time
import uuid
from collections.abc import Awaitable, Callable

import uvicorn
from fastapi import FastAPI, Request, Response

from serenite_kit.jwt_verify import UserPrincipal, UserTokenVerifier
from serenite_kit.logs import get_logger, install_uvicorn_error_filter
from serenite_kit.problems import AppError, install_problems, problem
from serenite_kit.service_token import ServiceSigner

_REQUEST_ID = re.compile(r'[A-Za-z0-9-]{1,64}')


def install_access_log(app: FastAPI) -> None:
    log = get_logger()

    @app.middleware('http')
    async def _access(request: Request, call_next: Callable[[Request], Awaitable[Response]]):  # type: ignore[no-untyped-def]
        started = time.perf_counter()
        given = request.headers.get('x-request-id', '')
        request_id = given if _REQUEST_ID.fullmatch(given) else str(uuid.uuid4())
        request.state.request_id = request_id
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers['x-request-id'] = request_id
            return response
        finally:
            route = getattr(request.scope.get('route'), 'path', 'unmatched')
            log.info(
                'request',
                extra={
                    'request_id': request_id,
                    'route': route,
                    'status': status,
                    'duration_ms': round((time.perf_counter() - started) * 1000, 1),
                },
            )


def require_user(
    verifier: UserTokenVerifier,
) -> Callable[[Request], Awaitable[UserPrincipal]]:
    async def dependency(request: Request) -> UserPrincipal:
        header = request.headers.get('authorization')
        if header is None:
            raise AppError('auth.missing_token', 401)
        parts = header.split(' ')
        if len(parts) != 2 or parts[0].lower() != 'bearer' or not parts[1]:
            raise AppError('auth.invalid_token', 401)
        return await verifier.verify(parts[1])

    return dependency


def require_admin(
    user: Callable[[Request], Awaitable[UserPrincipal]],
) -> Callable[[Request], Awaitable[UserPrincipal]]:
    async def dependency(request: Request) -> UserPrincipal:
        principal = await user(request)
        if 'admin' not in principal.roles:
            raise AppError('auth.forbidden', 403)
        if 'otp' not in principal.amr:
            raise AppError('auth.two_factor_required', 403)
        return principal

    return dependency


def require_fresh(
    user: Callable[[Request], Awaitable[UserPrincipal]], max_age: int = 600
) -> Callable[[Request], Awaitable[UserPrincipal]]:
    async def dependency(request: Request) -> UserPrincipal:
        principal = await user(request)
        if time.time() - principal.auth_time > max_age:
            raise AppError('auth.reauth_required', 403)
        return principal

    return dependency


def install_health(internal: FastAPI, ready: Callable[[], Awaitable[bool]]) -> None:
    @internal.get('/healthz')
    async def healthz() -> dict[str, str]:
        return {'status': 'ok'}

    @internal.get('/readyz', response_model=None)
    async def readyz():  # type: ignore[no-untyped-def]
        try:
            ok = await ready()
        except Exception:
            ok = False
        return {'status': 'ready'} if ok else problem(503, 'service.not_ready')


def install_jwks(internal: FastAPI, signer: ServiceSigner) -> None:
    @internal.get('/.well-known/jwks.json')
    async def jwks() -> dict[str, object]:
        return signer.jwks()


async def run_apps(
    public: FastAPI,
    internal: FastAPI,
    public_port: int,
    internal_port: int,
    ready: Callable[[], Awaitable[bool]],
) -> None:
    install_uvicorn_error_filter()
    for app in (public, internal):
        install_problems(app)
        install_access_log(app)
    install_health(internal, ready)
    servers = [
        uvicorn.Server(
            uvicorn.Config(app, host='0.0.0.0', port=port, log_config=None, access_log=False)
        )
        for app, port in ((public, public_port), (internal, internal_port))
    ]
    for server in servers:
        server.capture_signals = contextlib.nullcontext  # type: ignore[method-assign,assignment]

    def stop() -> None:
        for server in servers:
            server.should_exit = True

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        with contextlib.suppress(NotImplementedError):
            loop.add_signal_handler(sig, stop)
    try:
        await asyncio.gather(*(s.serve() for s in servers))
    finally:
        stop()
