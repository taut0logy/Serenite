import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi import FastAPI, WebSocket
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwks import UnknownKeyError
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.problems import AppError
from serenite_kit.ws_auth import authenticate_socket

PRIVATE = Ed25519PrivateKey.generate()
DENY = SessionDenylist()


class Keys:
    async def key(self, kid: str):  # type: ignore[no-untyped-def]
        if kid != 'k1':
            raise UnknownKeyError(kid)
        return PRIVATE.public_key()


def token(sid: str = 's1') -> str:
    now = int(time.time())
    claims = {
        'sub': 'u1',
        'sid': sid,
        'roles': ['user'],
        'auth_time': now,
        'amr': ['pwd'],
        'iss': 'auth',
        'aud': 'serenite-api',
        'iat': now,
        'exp': now + 300,
    }
    return jwt.encode(claims, PRIVATE, algorithm='EdDSA', headers={'kid': 'k1'})


def build() -> TestClient:
    app = FastAPI()
    verifier = UserTokenVerifier(Keys(), DENY)

    @app.websocket('/ws')
    async def ws(socket: WebSocket) -> None:
        await socket.accept()
        try:
            principal = await authenticate_socket(socket, verifier, DENY, timeout_s=0.2)
        except AppError:
            return
        await socket.send_text(principal.user_id)
        await socket.close()

    return TestClient(app)


def test_valid_token_returns_principal() -> None:
    with build().websocket_connect('/ws') as s:
        s.send_json({'type': 'auth', 'token': token()})
        assert s.receive_text() == 'u1'


def test_silence_closes_4401() -> None:
    with build().websocket_connect('/ws') as s, pytest.raises(WebSocketDisconnect) as e:
        s.receive_text()
    assert (e.value.code, e.value.reason) == (4401, '')


def test_revoked_session_closes_4401() -> None:
    DENY.add('gone', time.time() + 60)
    with build().websocket_connect('/ws') as s:
        s.send_json({'type': 'auth', 'token': token('gone')})
        with pytest.raises(WebSocketDisconnect) as e:
            s.receive_text()
    assert e.value.code == 4401


@pytest.mark.parametrize(
    'frame', [{'type': 'hello'}, {'type': 'auth'}, {'type': 'auth', 'token': 'x'}]
)
def test_bad_first_message_closes_4401(frame: dict[str, str]) -> None:
    with build().websocket_connect('/ws') as s:
        s.send_json(frame)
        with pytest.raises(WebSocketDisconnect) as e:
            s.receive_text()
    assert e.value.code == 4401
