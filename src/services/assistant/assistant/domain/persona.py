from typing import Literal

from pydantic import BaseModel, ConfigDict

COMPANION_NAMES = {'faisal': 'Faisal', 'layla': 'Layla'}


class Persona(BaseModel):
    model_config = ConfigDict(extra='forbid')

    companion: Literal['faisal', 'layla']
    language: Literal['bn', 'en', 'mixed']
    tone: Literal['gentle', 'direct']
    diaryLink: bool
