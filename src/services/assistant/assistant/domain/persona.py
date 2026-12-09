from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from assistant.domain.names import NAME_MAX


class PersonaSettings(BaseModel):
    model_config = ConfigDict(extra='forbid')

    name: str = Field(max_length=NAME_MAX)
    nameAlt: str = Field(default='', max_length=NAME_MAX)
    voice: Literal['male', 'female']
    language: Literal['bn', 'en', 'mixed']
    tone: Literal['gentle', 'direct']
    diaryLink: bool


class Persona(PersonaSettings):
    previousName: str | None = None
    renamedAt: datetime | None = None
