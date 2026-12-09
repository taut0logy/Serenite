import base64
import time

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ec import SECP256R1, generate_private_key
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from serenite_kit.service_token import ServiceSigner

DEV_KEY = 'MC4CAQAwBQYDK2VwBCIEIPYj+wJLMGt8988dGrubZkkc08Tuw2sYvaZC+MM1LnuS'


def public_from(signer: ServiceSigner) -> Ed25519PublicKey:
    jwk = signer.jwks()['keys'][0]  # type: ignore[index]
    return Ed25519PublicKey.from_public_bytes(base64.urlsafe_b64decode(jwk['x'] + '='))


def test_token_verifies_with_published_key() -> None:
    signer = ServiceSigner('assistant', DEV_KEY, clock=lambda: 1_000_000)
    token = signer.token('notify')
    header = jwt.get_unverified_header(token)
    assert header['alg'] == 'EdDSA'
    claims = jwt.decode(
        token,
        public_from(signer),
        algorithms=['EdDSA'],
        audience='notify',
        issuer='assistant',
        options={'verify_exp': False},
    )
    assert (claims['iat'], claims['exp']) == (1_000_000, 1_000_060)
    assert header['kid'] == signer.jwks()['keys'][0]['kid']  # type: ignore[index]


def test_expires_after_sixty_seconds() -> None:
    now = [time.time() - 59]
    signer = ServiceSigner('assistant', DEV_KEY, clock=lambda: now[0])
    key = public_from(signer)
    fresh = signer.token('notify')
    now[0] -= 2
    stale = signer.token('notify')
    jwt.decode(fresh, key, algorithms=['EdDSA'], audience='notify')
    with pytest.raises(jwt.ExpiredSignatureError):
        jwt.decode(stale, key, algorithms=['EdDSA'], audience='notify')


def test_jwks_has_no_private_part_and_explicit_kid_wins() -> None:
    jwk = ServiceSigner('assistant', DEV_KEY, 'k1').jwks()['keys'][0]  # type: ignore[index]
    assert jwk['kid'] == 'k1' and 'd' not in jwk and jwk['crv'] == 'Ed25519'


def test_non_ed25519_key_is_rejected() -> None:
    der = generate_private_key(SECP256R1()).private_bytes(
        serialization.Encoding.DER,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    with pytest.raises(ValueError):
        ServiceSigner('a', base64.b64encode(der).decode())
