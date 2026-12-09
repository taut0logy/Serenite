from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from assistant.domain.limits import BLOB_PATTERN, NOTEBOOK_MAX, TURN_MAX


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


class NotebookBody(Strict):
    blob: str = Field(min_length=1, max_length=NOTEBOOK_MAX, pattern=BLOB_PATTERN)


class NotebookOut(Strict):
    blob: str
    revision: int


class Revision(Strict):
    revision: int


class TurnBody(Strict):
    blob: str = Field(min_length=1, max_length=TURN_MAX, pattern=BLOB_PATTERN)


class TurnOut(Strict):
    seq: int
    blob: str


class Turns(Strict):
    turns: list[TurnOut]


class Created(Strict):
    id: UUID


class ConversationOut(Strict):
    id: UUID
    startedAt: datetime
    pendingMemory: bool


class Conversations(Strict):
    conversations: list[ConversationOut]
