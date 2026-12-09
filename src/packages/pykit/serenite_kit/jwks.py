import asyncio
import base64
import time
from typing import Protocol

import httpx
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey


class UnknownKeyError(Exception):
    pass


class KeySource(Protocol):
    async def key(self, kid: str) -> Ed25519PublicKey: ...


def _ed25519(jwk: dict[str, str]) -> Ed25519PublicKey:
    x = jwk['x']
    return Ed25519PublicKey.from_public_bytes(base64.urlsafe_b64decode(x + '=' * (-len(x) % 4)))


class JwksKeySource:
    def __init__(self, url: str, client: httpx.AsyncClient, ttl_s: int = 600) -> None:
        self._url = url
        self._client = client
        self._ttl = ttl_s
        self._keys: dict[str, Ed25519PublicKey] = {}
        self._fetched_at: float | None = None
        self._tried_at: float | None = None
        self._lock = asyncio.Lock()

    async def key(self, kid: str) -> Ed25519PublicKey:
        async with self._lock:
            now = time.monotonic()
            fresh = self._fetched_at is not None and now - self._fetched_at < self._ttl
            may_try = self._tried_at is None or now - self._tried_at >= 30
            if (kid not in self._keys or not fresh) and may_try:
                self._tried_at = now
                try:
                    await self._fetch(now)
                except Exception:
                    # A stale key still verifies while auth is down.
                    if kid not in self._keys:
                        raise
            elif kid not in self._keys and self._fetched_at is None:
                raise ConnectionError('jwks unavailable')
            if kid not in self._keys:
                raise UnknownKeyError(kid)
            return self._keys[kid]

    async def _fetch(self, now: float) -> None:
        res = await self._client.get(self._url)
        res.raise_for_status()
        keys: dict[str, Ed25519PublicKey] = {}
        for jwk in res.json()['keys']:
            if jwk.get('kty') == 'OKP' and jwk.get('crv') == 'Ed25519' and jwk.get('kid'):
                keys[jwk['kid']] = _ed25519(jwk)
        self._keys = keys
        self._fetched_at = now
