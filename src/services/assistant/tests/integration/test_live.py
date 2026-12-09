import asyncio
import contextlib
import json
import logging
import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
import uvicorn
from conftest import Keys, token
from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed

from assistant.application.ladder_actions import Ladder
from assistant.application.memory_pass import MemoryDeps
from assistant.application.rule_sets import RuleCache
from assistant.application.run_turn import TurnDeps
from assistant.application.voice_session import CompanionVoices, VoiceDeps
from assistant.domain.persona import Persona
from assistant.http.live_socket import LiveDeps
from assistant.http.routes import create_app
from assistant.infrastructure.classifier_fake import FakeClassifier
from assistant.infrastructure.model_fake import FakeChat
from assistant.infrastructure.pg_ladder import PgLadder
from assistant.infrastructure.pg_rules import PgRules
from assistant.infrastructure.pg_store import PgStore
from assistant.infrastructure.pg_usage import PgUsage
from assistant.infrastructure.prompts import Prompts
from assistant.infrastructure.stt_fake import FakeStt
from assistant.infrastructure.tts_fake import FakeTts
from serenite_kit.app import require_user
from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.problems import install_problems
from serenite_kit.risk import detect_risk

Pool = AsyncConnectionPool[AsyncConnection]
PERSONA = Persona(name='Mira', voice='female', language='en', tone='gentle', diaryLink=False)
EPOCH = datetime(2000, 1, 1, tzinfo=UTC)
SECRET = 'zebra-pancake-7731'


class Env:
    def __init__(self, store: PgStore, port: int, app: Any) -> None:
        self.store, self.port, self.app = store, port, app

    async def conversation(self, user: str) -> str:
        cid = uuid.uuid4()
        async with self.store.transaction() as tx:
            await tx.put_persona(user, PERSONA)
            await tx.create_conversation(user, cid)
        return str(cid)

    async def open(self, user: str) -> ClientConnection:
        ws = await connect(f'ws://127.0.0.1:{self.port}/v1/assistant/live')
        bearer = token(user)['authorization'].split(' ')[1]
        await ws.send(json.dumps({'type': 'auth', 'token': bearer}))
        return ws


class NoAlerts:
    async def alert(self, user_id: str) -> int:
        return 0


@pytest.fixture
async def env(pool: Pool) -> AsyncIterator[Env]:
    store, usage, rules = PgStore(pool), PgUsage(pool), PgRules(pool)
    prompts, model, ladder = Prompts(), FakeChat(), Ladder(PgLadder(pool), NoAlerts())
    verifier = UserTokenVerifier(Keys())
    turns = TurnDeps(
        model,
        FakeClassifier(),
        RuleCache(rules),
        detect_risk,
        ladder,
        prompts,
        usage,
        first_token_s=0.3,
    )
    live = LiveDeps(
        store,
        turns,
        ladder,
        verifier,
        SessionDenylist(),
        VoiceDeps(FakeStt(), FakeTts(), CompanionVoices('m', 'f')),
    )
    app = create_app(
        store,
        require_user(verifier),
        rules,
        RuleCache(rules),
        live,
        MemoryDeps(store, model, prompts, usage),
        usage=usage,
    )
    install_problems(app)
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=0, log_config=None))
    server.capture_signals = contextlib.nullcontext  # type: ignore[method-assign,assignment]
    task = asyncio.create_task(server.serve())
    while not server.started:  # noqa: ASYNC110
        await asyncio.sleep(0.02)
    yield Env(store, server.servers[0].sockets[0].getsockname()[1], app)
    server.should_exit = True
    await task


async def until(ws: ClientConnection, kind: str) -> list[dict[str, Any]]:
    seen: list[dict[str, Any]] = []
    async with asyncio.timeout(5):
        while True:
            frame = json.loads(await ws.recv())
            seen.append(frame)
            if frame['type'] == kind:
                return seen


async def start(env: Env, user: str) -> tuple[ClientConnection, str]:
    cid = await env.conversation(user)
    ws = await env.open(user)
    context = {'notebook': {'notes': []}, 'followUps': [], 'history': []}
    await ws.send(
        json.dumps({'type': 'start', 'conversationId': cid, 'mode': 'text', 'context': context})
    )
    await until(ws, 'ready')
    return ws, cid


async def say(ws: ClientConnection, turn: str, text: str) -> None:
    await ws.send(json.dumps({'type': 'user_text', 'turnId': turn, 'text': text}))


async def test_text_turn_streams_and_marks_the_conversation_pending(env: Env) -> None:
    ws, cid = await start(env, 'alice')
    await say(ws, 't1', 'hello')
    frames = await until(ws, 'reply_end')
    assert frames[0]['type'] == 'reply_start' and frames[0]['expression'] == 'warm'
    assert any(f['type'] == 'reply_delta' for f in frames)
    async with env.store.transaction() as tx:
        rows = await tx.list_conversations('alice', EPOCH, EPOCH)
    assert rows[0].pendingMemory is True
    await ws.send(json.dumps({'type': 'end'}))
    await ws.wait_closed()


async def test_hanging_model_at_level_two_keeps_the_socket_and_shows_safety(env: Env) -> None:
    ws, _ = await start(env, 'bob')
    await say(ws, 't1', '[fake:level=2] [fake:hang]')
    frames = await until(ws, 'reply_end')
    assert frames[0] == {'type': 'safety', 'level': 2, 'resources': True, 'responderOffered': True}
    await say(ws, 't2', 'are you there')
    assert (await until(ws, 'reply_end'))[0]['type'] == 'reply_start'
    await ws.close()


async def test_bad_token_oversize_and_second_socket(env: Env) -> None:
    bad = await connect(f'ws://127.0.0.1:{env.port}/v1/assistant/live')
    await bad.send(json.dumps({'type': 'auth', 'token': 'nope'}))
    with pytest.raises(ConnectionClosed) as closed:
        await bad.recv()
    assert closed.value.rcvd and closed.value.rcvd.code == 4401

    first, _ = await start(env, 'carol')
    second = await env.open('carol')
    with pytest.raises(ConnectionClosed) as replaced:
        await first.recv()
    assert replaced.value.rcvd and replaced.value.rcvd.code == 4409

    await second.send('x' * 70_000)
    with pytest.raises(ConnectionClosed) as big:
        await second.recv()
    assert big.value.rcvd and big.value.rcvd.code == 1009


async def test_nothing_from_a_turn_reaches_the_logs(env: Env) -> None:
    records: list[str] = []

    class Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            records.append(self.format(record))

    capture = Capture()
    root = logging.getLogger()
    root.addHandler(capture)
    previous = root.level
    root.setLevel(logging.INFO)
    logging.getLogger('serenite').addHandler(capture)
    try:
        ws, _ = await start(env, 'dave')
        await say(ws, 't1', f'{SECRET} [fake:hang] [fake:level=2]')
        await until(ws, 'reply_end')
        await say(ws, 't2', f'{SECRET} again')
        await until(ws, 'reply_end')
        await ws.close()
        await asyncio.sleep(0.1)
    finally:
        root.removeHandler(capture)
        root.setLevel(previous)
        logging.getLogger('serenite').removeHandler(capture)
    assert not [r for r in records if SECRET in r]


async def test_memory_pass_applies_ops_and_clears_pending(env: Env) -> None:
    ws, cid = await start(env, 'erin')
    await ws.close()
    body = {
        'conversationId': cid,
        'transcript': [{'role': 'user', 'text': 'walking helps me'}],
        'notebook': {'notes': []},
    }
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=env.app), base_url='http://assistant'
    ) as client:
        url = '/v1/assistant/memory/pass'
        out = await client.post(url, json=body, headers=token('erin'))
        assert out.status_code == 200
        assert [n['text'] for n in out.json()['notebook']['notes']] == ['Walking helps.']
        other = await client.post(url, json=body, headers=token('mallory'))
        assert other.status_code == 404
    async with env.store.transaction() as tx:
        assert (await tx.list_conversations('erin', EPOCH, EPOCH))[0].pendingMemory is False


async def test_junk_from_the_model_leaves_the_conversation_pending(env: Env) -> None:
    ws, cid = await start(env, 'finn')
    await ws.close()
    body = {
        'conversationId': cid,
        'transcript': [{'role': 'user', 'text': '[fake:junk]'}],
        'notebook': {'notes': []},
    }
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=env.app), base_url='http://assistant'
    ) as client:
        out = await client.post('/v1/assistant/memory/pass', json=body, headers=token('finn'))
    assert out.status_code == 502 and out.json()['code'] == 'assistant.model_unavailable'
    async with env.store.transaction() as tx:
        assert (await tx.list_conversations('finn', EPOCH, EPOCH))[0].pendingMemory is True


async def test_voice_turn_returns_transcripts_reply_and_audio(env: Env) -> None:
    cid = await env.conversation('gina')
    ws = await env.open('gina')
    await ws.send(json.dumps({'type': 'start', 'conversationId': cid, 'mode': 'voice'}))
    await until(ws, 'ready')
    await ws.send(b'hello there')
    await ws.send(b'<end>')
    kinds: list[str] = []
    audio: list[bytes] = []
    async with asyncio.timeout(5):
        while len(audio) < 2 or 'reply_end' not in kinds:
            raw = await ws.recv()
            if isinstance(raw, bytes):
                audio.append(raw)
            else:
                kinds.append(json.loads(raw)['type'])
    assert kinds[:2] == ['transcript', 'transcript']
    assert kinds.index('transcript') < kinds.index('reply_start')
    assert audio == [b'I hear you.', b'Tell me more.']
    await ws.close()


async def test_stray_audio_in_text_mode_is_invalid(env: Env) -> None:
    ws = await env.open('hana')
    cid = await env.conversation('hana')
    await ws.send(json.dumps({'type': 'start', 'conversationId': cid, 'mode': 'text'}))
    await until(ws, 'ready')
    await ws.send(b'stray audio')
    assert (await until(ws, 'error'))[-1]['code'] == 'request.invalid'
    await ws.close()
