import base64

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from serenite_kit.jwks import JwksKeySource

RAW = Ed25519PrivateKey.generate().public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
JWK = {'kty': 'OKP', 'crv': 'Ed25519', 'kid': 'k1', 'x': base64.urlsafe_b64encode(RAW).decode()}


async def test_auth_outage_serves_the_cached_key_and_fetches_at_most_once_per_window() -> None:
    calls: list[int] = []
    up = True

    def handler(_: httpx.Request) -> httpx.Response:
        calls.append(1)
        return httpx.Response(200, json={'keys': [JWK]}) if up else httpx.Response(503)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        source = JwksKeySource('http://auth/jwks', client, ttl_s=0)
        await source.key('k1')
        up = False
        source._tried_at = -1e9
        assert (await source.key('k1')).public_bytes(Encoding.Raw, PublicFormat.Raw) == RAW
        await source.key('k1')
        assert len(calls) == 2


async def test_first_fetch_failing_is_not_retried_inside_the_window() -> None:
    calls: list[int] = []

    def handler(_: httpx.Request) -> httpx.Response:
        calls.append(1)
        return httpx.Response(503)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        source = JwksKeySource('http://auth/jwks', client)
        for _ in range(3):
            with pytest.raises((httpx.HTTPStatusError, ConnectionError)):
                await source.key('k1')
        assert len(calls) == 1
