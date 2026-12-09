from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class PersonaSettings(BaseModel):
    model_config = ConfigDict(extra='forbid')

    name: str = Field(max_length=100)
    nameAlt: str = Field(default='', max_length=100)
    voice: Literal['male', 'female']
    language: Literal['bn', 'en', 'mixed']
    tone: Literal['gentle', 'direct']
    diaryLink: bool


class Persona(PersonaSettings):
    previousName: str | None = None
    renamedAt: datetime | None = None
