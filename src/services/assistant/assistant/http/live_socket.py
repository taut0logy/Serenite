import asyncio
import contextlib
import json
import time
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import FastAPI, WebSocket
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError
from starlette.websockets import WebSocketDisconnect

from assistant.application.ports import AssistantError, LadderPort, SafetyView, Store
from assistant.application.run_turn import Session, TurnDeps, run_turn, safety_frame
from assistant.application.start_session import start_session
from assistant.application.voice_session import VoiceDeps, VoiceSession
from assistant.domain.context_budget import Context
from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwt_verify import UserPrincipal, UserTokenVerifier
from serenite_kit.logs import get_logger
from serenite_kit.problems import AppError
from serenite_kit.ws_auth import UNAUTHORIZED, authenticate_socket

TEXT_MAX = 64 * 1024
BINARY_MAX = 32 * 1024
TOO_BIG = 1009
REPLACED = 4409
WATCH_S = 5.0


class Frame(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Start(Frame):
    type: Literal['start']
    conversationId: UUID
    mode: Literal['text', 'voice']
    context: Context = Field(default_factory=Context)


class UserText(Frame):
    type: Literal['user_text']
    turnId: str = Field(min_length=1, max_length=64)
    text: str


class NotNow(Frame):
    type: Literal['not_now']


class End(Frame):
    type: Literal['end']


class BargeIn(Frame):
    type: Literal['barge_in']


Inbound = Start | UserText | NotNow | End | BargeIn
Incoming = TypeAdapter(Annotated[Inbound, Field(discriminator='type')])


@dataclass
class LiveDeps:
    store: Store
    turns: TurnDeps
    ladder: LadderPort
    verifier: UserTokenVerifier
    denylist: SessionDenylist
    voice: VoiceDeps | None = None
    sockets: dict[str, WebSocket] = field(default_factory=dict)
    connections: dict[str, 'Connection'] = field(default_factory=dict)

    async def push_safety(self, user_id: str, view: SafetyView) -> None:
        conn = self.connections.get(user_id)
        if conn is not None:
            with contextlib.suppress(Exception):
                await conn.send(safety_frame(view))


def _stale(deps: LiveDeps, principal: UserPrincipal) -> bool:
    return deps.denylist.has(principal.session_id) or time.time() > principal.expires_at


async def _watch(ws: WebSocket, deps: LiveDeps, principal: UserPrincipal) -> None:
    while True:
        await asyncio.sleep(WATCH_S)
        if _stale(deps, principal):
            return await ws.close(code=UNAUTHORIZED)


class Connection:
    def __init__(self, deps: LiveDeps, ws: WebSocket, user_id: str) -> None:
        self.deps, self.ws, self.user_id = deps, ws, user_id
        self.session: Session | None = None
        self.task: asyncio.Task[None] | None = None
        self.voice: VoiceSession | None = None
        self._lock = asyncio.Lock()
        self.ended = False

    async def send(self, frame: dict[str, Any]) -> None:
        async with self._lock:
            await self.ws.send_text(json.dumps(frame))

    async def send_audio(self, pcm: bytes) -> None:
        async with self._lock:
            await self.ws.send_bytes(pcm)

    async def error(self, code: str) -> None:
        await self.send({'type': 'error', 'code': code})

    async def audio(self, pcm: bytes) -> bool:
        if self.voice is None:
            await self.error('request.invalid')
            return True
        await self.voice.feed(pcm)
        return not self.ended

    async def _run(self, session: Session, frame: UserText) -> None:
        try:
            await run_turn(self.deps.turns, session, frame.turnId, frame.text, self.send)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            get_logger().error('turn failed', extra={'error': type(exc).__name__})
            with contextlib.suppress(Exception):
                await self.error('internal')

    async def handle(self, frame: Inbound) -> bool:
        if isinstance(frame, End):
            return False
        if isinstance(frame, Start):
            await self._start(frame)
        elif self.session is None:
            await self.error('assistant.not_started')
        elif isinstance(frame, NotNow):
            await self.deps.ladder.not_now(self.user_id, self.session.conversation_id)
        elif isinstance(frame, BargeIn):
            if self.voice is not None:
                await self.voice.barge_in()
        elif (self.task and not self.task.done()) or (self.voice and self.voice.busy):
            await self.error('assistant.busy')
        else:
            self.task = asyncio.create_task(self._run(self.session, frame))
        return True

    async def _start(self, frame: Start) -> None:
        if self.session is not None:
            return await self.error('assistant.already_started')
        if frame.mode == 'voice' and self.deps.voice is None:
            return await self.error('assistant.voice_unavailable')
        try:
            self.session = await start_session(
                self.deps.store, self.user_id, frame.conversationId, frame.context
            )
        except AssistantError as exc:
            return await self.error(exc.code)
        if frame.mode == 'voice' and self.deps.voice is not None:
            self.voice = VoiceSession(
                self.deps.turns,
                self.deps.voice,
                self.session,
                self.send,
                self.send_audio,
                self._end,
            )
        await self.send({'type': 'ready'})

    async def _end(self) -> None:
        self.ended = True

    async def close(self) -> None:
        if self.voice is not None:
            await self.voice.close()
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)


async def _read(ws: WebSocket) -> Inbound | bytes | None:
    msg = await ws.receive()
    if msg['type'] == 'websocket.disconnect':
        raise WebSocketDisconnect(msg.get('code', 1000))
    if msg.get('bytes') is not None:
        if len(msg['bytes']) > BINARY_MAX:
            await ws.close(code=TOO_BIG)
            raise WebSocketDisconnect(TOO_BIG)
        return bytes(msg['bytes'])
    text = msg.get('text') or ''
    if len(text.encode()) > TEXT_MAX:
        await ws.close(code=TOO_BIG)
        raise WebSocketDisconnect(TOO_BIG)
    try:
        return Incoming.validate_json(text)
    except ValidationError:
        return None


def register_live(app: FastAPI, deps: LiveDeps) -> None:
    @app.websocket('/v1/assistant/live')
    async def live(ws: WebSocket) -> None:
        await ws.accept()
        try:
            principal = await authenticate_socket(ws, deps.verifier, deps.denylist)
        except AppError:
            return
        conn = Connection(deps, ws, principal.user_id)
        previous = deps.sockets.get(principal.user_id)
        deps.sockets[principal.user_id] = ws
        deps.connections[principal.user_id] = conn
        if previous is not None:
            with contextlib.suppress(Exception):
                await previous.close(code=REPLACED)
        watcher = asyncio.create_task(_watch(ws, deps, principal))
        try:
            while True:
                frame = await _read(ws)
                if _stale(deps, principal):
                    await ws.close(code=UNAUTHORIZED)
                    break
                if frame is None:
                    await conn.error('request.invalid')
                elif isinstance(frame, bytes):
                    if not await conn.audio(frame):
                        break
                elif not await conn.handle(frame):
                    break
        except WebSocketDisconnect:
            pass
        finally:
            watcher.cancel()
            await conn.close()
            if deps.sockets.get(principal.user_id) is ws:
                del deps.sockets[principal.user_id]
                del deps.connections[principal.user_id]
        with contextlib.suppress(Exception):
            await ws.close()
