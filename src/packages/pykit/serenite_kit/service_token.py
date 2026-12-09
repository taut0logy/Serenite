import base64
import hashlib
import json
import time
from collections.abc import Callable

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

TTL_S = 60


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b'=').decode()


class ServiceSigner:
    def __init__(
        self,
        issuer: str,
        private_key_b64: str,
        kid: str | None = None,
        clock: Callable[[], float] = time.time,
    ) -> None:
        key = serialization.load_der_private_key(base64.b64decode(private_key_b64.strip()), None)
        if not isinstance(key, Ed25519PrivateKey):
            raise ValueError('signing key must be Ed25519')
        self._key = key
        self._issuer = issuer
        self._clock = clock
        raw = key.public_key().public_bytes(
            serialization.Encoding.Raw, serialization.PublicFormat.Raw
        )
        self._x = _b64url(raw)
        thumb = json.dumps({'crv': 'Ed25519', 'kty': 'OKP', 'x': self._x}, separators=(',', ':'))
        self._kid = kid or _b64url(hashlib.sha256(thumb.encode()).digest())

    def token(self, audience: str) -> str:
        now = int(self._clock())
        claims = {'iss': self._issuer, 'aud': audience, 'iat': now, 'exp': now + TTL_S}
        return jwt.encode(claims, self._key, algorithm='EdDSA', headers={'kid': self._kid})

    def jwks(self) -> dict[str, object]:
        jwk = {
            'kty': 'OKP',
            'crv': 'Ed25519',
            'x': self._x,
            'kid': self._kid,
            'alg': 'EdDSA',
            'use': 'sig',
        }
        return {'keys': [jwk]}
