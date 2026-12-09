import time
from typing import Any

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwks import UnknownKeyError
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.problems import AppError

PRIVATE = Ed25519PrivateKey.generate()


class Keys:
    def __init__(self, error: Exception | None = None) -> None:
        self.error = error

    async def key(self, kid: str):  # type: ignore[no-untyped-def]
        if self.error:
            raise self.error
        if kid != 'k1':
            raise UnknownKeyError(kid)
        return PRIVATE.public_key()


def claims(**over: Any) -> dict[str, Any]:
    now = int(time.time())
    base = {
        'sub': 'u1',
        'sid': 's1',
        'roles': ['user'],
        'iss': 'auth',
        'aud': 'serenite-api',
        'iat': now,
        'exp': now + 300,
    }
    return {k: v for k, v in {**base, **over}.items() if v is not None}


def sign(payload: dict[str, Any], kid: str | None = 'k1') -> str:
    headers = {'kid': kid} if kid else {}
    return jwt.encode(payload, PRIVATE, algorithm='EdDSA', headers=headers)


async def fails(token: str, code: str, status: int = 401, **kw: Any) -> None:
    v = UserTokenVerifier(kw.pop('keys', Keys()), kw.pop('denylist', None))
    with pytest.raises(AppError) as e:
        await v.verify(token)
    assert (e.value.code, e.value.status) == (code, status)


async def test_valid_token() -> None:
    p = await UserTokenVerifier(Keys()).verify(sign(claims(roles=['user', 'admin'])))
    assert (p.user_id, p.session_id, p.roles) == ('u1', 's1', ('user', 'admin'))


async def test_hs256_with_same_kid_is_rejected() -> None:
    token = jwt.encode(claims(), 'x' * 32, algorithm='HS256', headers={'kid': 'k1'})
    await fails(token, 'auth.invalid_token')


async def test_alg_none_is_rejected() -> None:
    token = jwt.encode(claims(), None, algorithm='none', headers={'kid': 'k1'})  # type: ignore[arg-type]
    await fails(token, 'auth.invalid_token')


async def test_unknown_kid_and_missing_kid_are_the_tokens_fault() -> None:
    await fails(sign(claims(), kid='other'), 'auth.invalid_token')
    await fails(sign(claims(), kid=None), 'auth.invalid_token')


@pytest.mark.parametrize('over', [{'iss': 'evil'}, {'aud': 'other'}, {'sid': None}, {'sub': ''}])
async def test_bad_claims(over: dict[str, Any]) -> None:
    await fails(sign(claims(**over)), 'auth.invalid_token')


@pytest.mark.parametrize('roles', [[], ['root'], 'user'])
async def test_bad_roles(roles: Any) -> None:
    await fails(sign(claims(roles=roles)), 'auth.invalid_token')


async def test_expired() -> None:
    now = int(time.time())
    await fails(sign(claims(iat=now - 400, exp=now - 100)), 'auth.token_expired')


async def test_iat_in_the_future() -> None:
    await fails(sign(claims(iat=int(time.time()) + 120)), 'auth.invalid_token')


async def test_token_older_than_ten_minutes() -> None:
    now = int(time.time())
    await fails(sign(claims(iat=now - 700, exp=now + 300)), 'auth.token_expired')


async def test_denylisted_session() -> None:
    deny = SessionDenylist()
    deny.add('s1', time.time() + 60)
    await fails(sign(claims()), 'auth.session_revoked', denylist=deny)


async def test_jwks_failure_is_503() -> None:
    keys = Keys(httpx.ConnectError('down'))
    await fails(sign(claims()), 'auth.unavailable', 503, keys=keys)
