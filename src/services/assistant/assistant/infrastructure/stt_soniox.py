import json
from collections.abc import AsyncIterator
from typing import Any

from websockets.asyncio.client import ClientConnection, connect

from assistant.application.ports import Transcript

URL = 'wss://stt-rt.soniox.com/transcribe-websocket'
MARKERS = {'<end>', '<fin>'}


class SttError(Exception):
    pass


class SonioxSttSession:
    def __init__(
        self, key: str, model: str, langs: list[str], terms: list[str] | None = None, url: str = URL
    ) -> None:
        self._key, self._model, self._langs, self._url = key, model, langs, url
        self._terms = list(terms or [])
        self._ws: ClientConnection | None = None

    async def _socket(self) -> ClientConnection:
        if self._ws is None:
            ws = await connect(
                self._url, additional_headers={'Authorization': f'Bearer {self._key}'}
            )
            config = {
                'model': self._model,
                'audio_format': 'pcm_s16le',
                'sample_rate': 16000,
                'num_channels': 1,
                'language_hints': self._langs,
                'enable_endpoint_detection': True,
                'max_endpoint_delay_ms': 500,
            }
            if self._terms:
                config['context'] = {'terms': self._terms}
            await ws.send(json.dumps(config))
            self._ws = ws
        return self._ws

    async def send(self, pcm: bytes) -> None:
        await (await self._socket()).send(pcm)

    async def finalize(self) -> None:
        await (await self._socket()).send(json.dumps({'type': 'finalize'}))

    async def events(self) -> AsyncIterator[Transcript]:
        ws = await self._socket()
        finals = ''
        async for raw in ws:
            msg: dict[str, Any] = json.loads(raw)
            if msg.get('error_code'):
                raise SttError(str(msg.get('error_type', msg['error_code'])))
            live, marked = '', False
            for token in msg.get('tokens', []):
                text = str(token['text'])
                if text in MARKERS:
                    marked = True
                elif token.get('is_final'):
                    finals += text
                else:
                    live += text
            if marked and finals.strip():
                yield Transcript(finals.strip(), True, True)
                finals = ''
            elif finals or live:
                yield Transcript((finals + live).strip())
            if msg.get('finished'):
                if finals.strip():
                    yield Transcript(finals.strip(), True)
                return

    async def end_audio(self) -> None:
        await (await self._socket()).send('')

    async def close(self) -> None:
        if self._ws is not None:
            await self._ws.close()


class SonioxStt:
    def __init__(self, key: str, model: str) -> None:
        self._key, self._model = key, model

    def session(self, langs: list[str], terms: list[str]) -> SonioxSttSession:
        return SonioxSttSession(self._key, self._model, langs, terms)
