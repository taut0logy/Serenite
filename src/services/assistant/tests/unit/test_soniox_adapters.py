import base64
import json
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any

from websockets.asyncio.server import ServerConnection, serve

from assistant.application.voice_session import CompanionVoices
from assistant.infrastructure.stt_soniox import SonioxSttSession
from assistant.infrastructure.tts_soniox import SonioxTtsSession


@asynccontextmanager
async def server(handler: Callable[[ServerConnection], Awaitable[None]]) -> AsyncIterator[str]:
    async with serve(handler, '127.0.0.1', 0) as srv:
        yield f'ws://127.0.0.1:{next(iter(srv.sockets)).getsockname()[1]}'


def tokens(*items: tuple[str, bool]) -> str:
    return json.dumps({'tokens': [{'text': t, 'is_final': f} for t, f in items]})


async def test_stt_session_sends_config_and_turns_tokens_into_transcripts() -> None:
    seen: list[Any] = []

    async def handler(ws: ServerConnection) -> None:
        seen.append(json.loads(await ws.recv()))
        seen.append(ws.request.headers['Authorization'] if ws.request else '')
        await ws.recv()
        await ws.send(tokens(('I am', True), (' he', False)))
        await ws.send(tokens((' here', True), ('<end>', True)))
        await ws.send(json.dumps({'tokens': [], 'finished': True}))

    async with server(handler) as url:
        session = SonioxSttSession('k', 'stt-rt-v5', ['bn', 'en'], ['Serenite'], url=url)
        await session.send(b'\x00\x00')
        got = [t async for t in session.events()]
        await session.close()
    assert [(t.text, t.final) for t in got] == [('I am he', False), ('I am here', True)]
    assert got[-1].endpoint
    assert seen[0] == {
        'model': 'stt-rt-v5',
        'audio_format': 'pcm_s16le',
        'sample_rate': 16000,
        'num_channels': 1,
        'language_hints': ['bn', 'en'],
        'context': {'terms': ['Serenite']},
        'enable_endpoint_detection': True,
        'max_endpoint_delay_ms': 500,
    }
    assert seen[1] == 'Bearer k'


async def test_tts_session_streams_audio_until_terminated_and_cancels() -> None:
    seen: list[Any] = []

    async def handler(ws: ServerConnection) -> None:
        config = json.loads(await ws.recv())
        seen.append(config)
        text = json.loads(await ws.recv())
        seen.append(text)
        audio = base64.b64encode(b'pcm').decode()
        await ws.send(
            json.dumps({'audio': audio, 'audio_end': False, 'stream_id': config['stream_id']})
        )
        await ws.send(
            json.dumps({'audio': '', 'audio_end': True, 'stream_id': config['stream_id']})
        )
        await ws.send(json.dumps({'terminated': True, 'stream_id': config['stream_id']}))

    async with server(handler) as url:
        session = SonioxTtsSession('k', 'tts-rt-v2', 'Layla', 'bn', url)
        await session.say('hello', True)
        assert [c async for c in session.audio()] == [b'pcm']
    assert seen[0]['audio_format'] == 'pcm_s16le' and seen[0]['sample_rate'] == 24000
    assert (seen[0]['voice'], seen[0]['language']) == ('Layla', 'bn')
    assert seen[1] == {'text': 'hello', 'text_end': True, 'stream_id': seen[0]['stream_id']}


def test_soniox_voice_defaults_and_env_override() -> None:
    from assistant.main import soniox_voices

    assert soniox_voices({}) == CompanionVoices('Faisal', 'Layla')
    assert soniox_voices({'ASSISTANT_TTS_VOICE_MALE': 'X'}) == CompanionVoices('X', 'Layla')
