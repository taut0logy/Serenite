import time
from dataclasses import dataclass

import jwt

from serenite_kit.contracts import ROLES
from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwks import KeySource, UnknownKeyError
from serenite_kit.problems import AppError

MAX_TOKEN_AGE_S = 600


@dataclass(frozen=True)
class UserPrincipal:
    user_id: str
    session_id: str
    roles: tuple[str, ...]
    auth_time: int
    amr: tuple[str, ...]


def _invalid() -> AppError:
    return AppError('auth.invalid_token', 401)


def _is_id(v: object) -> bool:
    return isinstance(v, str) and len(v) > 0


class UserTokenVerifier:
    def __init__(
        self,
        keys: KeySource,
        denylist: SessionDenylist | None = None,
        clock_tolerance_s: int = 30,
    ) -> None:
        self._keys = keys
        self._denylist = denylist
        self._tol = clock_tolerance_s

    async def verify(self, token: str) -> UserPrincipal:
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError:
            raise _invalid() from None
        kid = header.get('kid')
        if header.get('alg') != 'EdDSA' or not isinstance(kid, str) or not kid:
            raise _invalid()
        try:
            key = await self._keys.key(kid)
        except UnknownKeyError:
            raise _invalid() from None
        except Exception:
            raise AppError('auth.unavailable', 503) from None
        try:
            claims = jwt.decode(
                token,
                key,
                algorithms=['EdDSA'],
                issuer='auth',
                audience='serenite-api',
                leeway=self._tol,
                options={'require': ['iat', 'exp']},
            )
        except jwt.ExpiredSignatureError:
            raise AppError('auth.token_expired', 401) from None
        except jwt.PyJWTError:
            raise _invalid() from None
        iat = claims['iat']
        if not isinstance(iat, int | float) or isinstance(iat, bool):
            raise _invalid()
        if time.time() - iat - self._tol > MAX_TOKEN_AGE_S:
            raise AppError('auth.token_expired', 401)
        sub, sid, roles = claims.get('sub'), claims.get('sid'), claims.get('roles')
        auth_time, amr = claims.get('auth_time', 0), claims.get('amr', [])
        if (
            not isinstance(sub, str)
            or not isinstance(sid, str)
            or not sub
            or not sid
            or not isinstance(roles, list)
            or not roles
            or not all(isinstance(r, str) and r in ROLES for r in roles)
            or not isinstance(auth_time, int)
            or isinstance(auth_time, bool)
            or auth_time < 0
            or auth_time > time.time() + self._tol
            or not isinstance(amr, list)
            or not all(isinstance(m, str) for m in amr)
        ):
            raise _invalid()
        if self._denylist is not None and self._denylist.has(sid):
            raise AppError('auth.session_revoked', 401)
        return UserPrincipal(
            user_id=sub, session_id=sid, roles=tuple(roles), auth_time=auth_time, amr=tuple(amr)
        )
