import asyncio
import json

from fastapi import WebSocket

from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwt_verify import UserPrincipal, UserTokenVerifier
from serenite_kit.problems import AppError

UNAUTHORIZED = 4401


async def _first_text(ws: WebSocket) -> str | None:
    msg = await ws.receive()
    return msg.get('text') if msg['type'] == 'websocket.receive' else None


async def authenticate_socket(
    ws: WebSocket,
    verifier: UserTokenVerifier,
    denylist: SessionDenylist,
    timeout_s: float = 5.0,
) -> UserPrincipal:
    try:
        text = await asyncio.wait_for(_first_text(ws), timeout_s)
        data = json.loads(text) if text else None
        token = data.get('token') if isinstance(data, dict) and data.get('type') == 'auth' else None
        if not isinstance(token, str) or not token:
            raise AppError('auth.invalid_token', 401)
        principal = await verifier.verify(token)
        if denylist.has(principal.session_id):
            raise AppError('auth.session_revoked', 401)
    except (TimeoutError, ValueError, AppError):
        await ws.close(code=UNAUTHORIZED)
        raise AppError('auth.invalid_token', 401) from None
    return principal
