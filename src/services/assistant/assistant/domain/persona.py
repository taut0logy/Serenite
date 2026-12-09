from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints

from assistant.domain.limits import NAME_MAX

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=NAME_MAX)]


class Persona(BaseModel):
    model_config = ConfigDict(extra='forbid')

    name: Name
    voice: Literal['male', 'female']
    language: Literal['bn', 'en', 'mixed']
    tone: Literal['gentle', 'direct']
    diaryLink: bool
