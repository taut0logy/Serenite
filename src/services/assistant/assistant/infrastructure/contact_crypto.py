import base64
import hashlib
import hmac
import json
import os
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

NONCE = 12


def _key(b64: str) -> bytes:
    raw = base64.b64decode(b64)
    if len(raw) != 32:
        raise ValueError('key must be 32 bytes')
    return raw


class ContactVault:
    def __init__(self, keys: dict[str, str], current: str, index_key: str) -> None:
        self._keys = {kid: AESGCM(_key(v)) for kid, v in keys.items()}
        self._current, self._index = current, _key(index_key)

    @classmethod
    def from_env(cls) -> 'ContactVault':
        kid = os.environ.get('ASSISTANT_KEY_ID', 'k1')
        return cls(
            {kid: os.environ['ASSISTANT_KEY_ENCRYPTION_KEY']},
            kid,
            os.environ['ASSISTANT_INDEX_KEY'],
        )

    def seal(self, aad: str, data: dict[str, Any]) -> tuple[str, bytes]:
        nonce = os.urandom(NONCE)
        plain = json.dumps(data, separators=(',', ':')).encode()
        sealed = self._keys[self._current].encrypt(nonce, plain, aad.encode())
        return self._current, nonce + sealed

    def open(self, key_id: str, aad: str, sealed: bytes) -> dict[str, Any]:
        plain = self._keys[key_id].decrypt(sealed[:NONCE], sealed[NONCE:], aad.encode())
        return json.loads(plain)  # type: ignore[no-any-return]

    def blind(self, kind: str, value: str) -> bytes:
        return hmac.new(self._index, f'{kind}:{value}'.encode(), hashlib.sha256).digest()
