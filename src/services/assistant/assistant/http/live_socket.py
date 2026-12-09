import asyncio
import contextlib
import json
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import FastAPI, WebSocket
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError
from starlette.websockets import WebSocketDisconnect

from assistant.application.ports import AssistantError, LadderPort, SafetyView, Store
from assistant.application.run_turn import Session, TurnDeps, run_turn, safety_frame
from assistant.application.start_session import start_session
from assistant.domain.context_budget import Context
from serenite_kit.denylist import SessionDenylist
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.logs import get_logger
from serenite_kit.problems import AppError
from serenite_kit.ws_auth import authenticate_socket

TEXT_MAX = 64 * 1024
BINARY_MAX = 32 * 1024
TOO_BIG = 1009
REPLACED = 4409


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


Incoming = TypeAdapter(Annotated[Start | UserText | NotNow | End, Field(discriminator='type')])


@dataclass
class LiveDeps:
    store: Store
    turns: TurnDeps
    ladder: LadderPort
    verifier: UserTokenVerifier
    denylist: SessionDenylist
    sockets: dict[str, WebSocket] = field(default_factory=dict)
    connections: dict[str, 'Connection'] = field(default_factory=dict)

    async def push_safety(self, user_id: str, view: SafetyView) -> None:
        conn = self.connections.get(user_id)
        if conn is not None:
            with contextlib.suppress(Exception):
                await conn.send(safety_frame(view))


class Connection:
    def __init__(self, deps: LiveDeps, ws: WebSocket, user_id: str) -> None:
        self.deps, self.ws, self.user_id = deps, ws, user_id
        self.session: Session | None = None
        self.task: asyncio.Task[None] | None = None
        self._lock = asyncio.Lock()

    async def send(self, frame: dict[str, Any]) -> None:
        async with self._lock:
            await self.ws.send_text(json.dumps(frame))

    async def error(self, code: str) -> None:
        await self.send({'type': 'error', 'code': code})

    async def _run(self, session: Session, frame: UserText) -> None:
        try:
            await run_turn(self.deps.turns, session, frame.turnId, frame.text, self.send)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            get_logger().error('turn failed', extra={'error': type(exc).__name__})
            with contextlib.suppress(Exception):
                await self.error('internal')

    async def handle(self, frame: Start | UserText | NotNow | End) -> bool:
        if isinstance(frame, End):
            return False
        if isinstance(frame, Start):
            await self._start(frame)
        elif self.session is None:
            await self.error('assistant.not_started')
        elif isinstance(frame, NotNow):
            await self.deps.ladder.not_now(self.user_id, self.session.conversation_id)
        elif self.task and not self.task.done():
            await self.error('assistant.busy')
        else:
            self.task = asyncio.create_task(self._run(self.session, frame))
        return True

    async def _start(self, frame: Start) -> None:
        if self.session is not None:
            return await self.error('assistant.already_started')
        try:
            self.session = await start_session(
                self.deps.store, self.user_id, frame.conversationId, frame.context
            )
        except AssistantError as exc:
            return await self.error(exc.code)
        await self.send({'type': 'ready'})

    async def close(self) -> None:
        if self.task and not self.task.done():
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)


async def _read(ws: WebSocket) -> Start | UserText | NotNow | End | None:
    msg = await ws.receive()
    if msg['type'] == 'websocket.disconnect':
        raise WebSocketDisconnect(msg.get('code', 1000))
    if msg.get('bytes') is not None:
        if len(msg['bytes']) > BINARY_MAX:
            await ws.close(code=TOO_BIG)
            raise WebSocketDisconnect(TOO_BIG)
        return None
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
        try:
            while True:
                frame = await _read(ws)
                if frame is None:
                    await conn.error('request.invalid')
                elif not await conn.handle(frame):
                    break
        except WebSocketDisconnect:
            pass
        finally:
            await conn.close()
            if deps.sockets.get(principal.user_id) is ws:
                del deps.sockets[principal.user_id]
                del deps.connections[principal.user_id]
        with contextlib.suppress(Exception):
            await ws.close()
