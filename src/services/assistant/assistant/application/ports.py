from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol
from uuid import UUID

from assistant.domain.context_budget import Context, Message
from assistant.domain.levels import Level
from assistant.domain.notebook_ops import Notebook
from assistant.domain.persona import Persona


class AssistantError(Exception):
    def __init__(self, code: str, status: int, **extra: Any) -> None:
        super().__init__(code)
        self.code = code
        self.status = status
        self.extra = extra


def conflict(revision: int) -> AssistantError:
    return AssistantError('assistant.revision_conflict', 412, revision=revision)


def not_found() -> AssistantError:
    return AssistantError('assistant.not_found', 404)


@dataclass(frozen=True)
class Precondition:
    create: bool = False
    revision: int | None = None


@dataclass(frozen=True)
class NotebookRow:
    blob: str
    revision: int


@dataclass(frozen=True)
class ConversationRow:
    id: UUID
    startedAt: datetime
    pendingMemory: bool


@dataclass(frozen=True)
class TurnRow:
    seq: int
    blob: str


class Tx(Protocol):
    async def bump(self, user_id: str, kind: str, bucket: str) -> int: ...
    async def get_persona(self, user_id: str) -> Persona | None: ...
    async def put_persona(self, user_id: str, persona: Persona) -> None: ...
    async def get_notebook(self, user_id: str) -> NotebookRow | None: ...
    async def insert_notebook(self, user_id: str, blob: str) -> bool: ...
    async def update_notebook(self, user_id: str, blob: str) -> int: ...
    async def create_conversation(self, user_id: str, conversation_id: UUID) -> None: ...
    async def list_conversations(
        self, user_id: str, since: datetime, floor: datetime
    ) -> list[ConversationRow]: ...
    async def conversation_started(
        self, user_id: str, conversation_id: UUID
    ) -> datetime | None: ...
    async def owns_conversation(self, user_id: str, conversation_id: UUID) -> bool: ...
    async def insert_turn(self, conversation_id: UUID, seq: int, blob: str) -> bool: ...
    async def list_turns(self, conversation_id: UUID) -> list[TurnRow]: ...
    async def delete_conversation(self, user_id: str, conversation_id: UUID) -> None: ...
    async def delete_older(self, cutoff: datetime) -> int: ...
    async def wipe(self, user_id: str) -> None: ...
    async def erase_kept(self, user_id: str) -> None: ...
    async def lock_memory(self, user_id: str) -> None: ...
    async def set_pending(self, conversation_id: UUID, pending: bool) -> None: ...


class Store(Protocol):
    def transaction(self) -> AbstractAsyncContextManager[Tx]: ...


class UsageStore(Protocol):
    async def bump(self, user_id: str, kind: str, bucket: str) -> int: ...


@dataclass(frozen=True)
class SafetyView:
    level: int
    resources: bool
    responderOffered: bool
    countdownEndsAt: datetime | None = None
    contactsAlerted: bool | None = None


class LadderPort(Protocol):
    async def reach(self, user_id: str, conversation_id: UUID, level: Level) -> SafetyView: ...
    async def not_now(self, user_id: str, conversation_id: UUID) -> None: ...


class ChatModel(Protocol):
    def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]: ...


class Prompts(Protocol):
    def system(self, persona: Persona, level: int, renamed: bool = False) -> str: ...
    def turns(self, context: Context, text: str) -> list[Message]: ...
    def refusal(self, lang: str) -> str: ...
    def fallback(self, lang: str) -> str: ...
    def memory_system(self) -> str: ...
    def memory_turns(self, transcript: list[Message], notebook: Notebook) -> list[Message]: ...


@dataclass(frozen=True)
class Transcript:
    text: str
    final: bool = False
    endpoint: bool = False


class SttSession(Protocol):
    async def send(self, pcm: bytes) -> None: ...
    async def finalize(self) -> None: ...
    def events(self) -> AsyncIterator[Transcript]: ...
    async def close(self) -> None: ...


class SpeechToText(Protocol):
    def session(self, langs: list[str], terms: list[str]) -> SttSession: ...


class TtsSession(Protocol):
    async def say(self, fragment: str, last: bool) -> None: ...
    def audio(self) -> AsyncIterator[bytes]: ...
    async def cancel(self) -> None: ...


class TextToSpeech(Protocol):
    def session(self, voice: str, lang: str) -> TtsSession: ...
