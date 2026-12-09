import asyncio
import base64
import json
from collections.abc import AsyncIterator
from typing import Any
from uuid import uuid4

from websockets.asyncio.client import ClientConnection, connect

URL = 'wss://tts-rt.soniox.com/tts-websocket'
SAMPLE_RATE = 24000


class TtsError(Exception):
    pass


class SonioxTtsSession:
    def __init__(self, key: str, model: str, voice: str, lang: str, url: str = URL) -> None:
        self._key, self._model, self._voice, self._lang, self._url = key, model, voice, lang, url
        self._id = uuid4().hex
        self._ws: ClientConnection | None = None
        self._lock = asyncio.Lock()

    async def _socket(self) -> ClientConnection:
        async with self._lock:
            if self._ws is None:
                ws = await connect(
                    self._url, additional_headers={'Authorization': f'Bearer {self._key}'}
                )
                config = {
                    'model': self._model,
                    'language': self._lang,
                    'voice': self._voice,
                    'audio_format': 'pcm_s16le',
                    'sample_rate': SAMPLE_RATE,
                    'stream_id': self._id,
                }
                await ws.send(json.dumps(config))
                self._ws = ws
            return self._ws

    async def say(self, fragment: str, last: bool) -> None:
        body = {'text': fragment, 'text_end': last, 'stream_id': self._id}
        await (await self._socket()).send(json.dumps(body))

    async def audio(self) -> AsyncIterator[bytes]:
        ws = await self._socket()
        try:
            async for raw in ws:
                msg: dict[str, Any] = json.loads(raw)
                if msg.get('error_code'):
                    raise TtsError(str(msg.get('error_type', msg['error_code'])))
                if msg.get('audio'):
                    yield base64.b64decode(msg['audio'])
                if msg.get('terminated'):
                    return
        finally:
            await ws.close()

    async def cancel(self) -> None:
        if self._ws is not None:
            try:
                await self._ws.send(json.dumps({'stream_id': self._id, 'cancel': True}))
            finally:
                await self._ws.close()


class SonioxTts:
    def __init__(self, key: str, model: str) -> None:
        self._key, self._model = key, model

    def session(self, voice: str, lang: str) -> SonioxTtsSession:
        return SonioxTtsSession(self._key, self._model, voice, lang)
