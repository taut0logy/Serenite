import pytest
from pydantic import ValidationError

from assistant.domain.persona import Persona


def test_voice_is_male_or_female() -> None:
    for bad in ('', 'Female', 'robot'):
        with pytest.raises(ValidationError):
            Persona.model_validate(
                {'name': 'a', 'voice': bad, 'language': 'en', 'tone': 'direct', 'diaryLink': False}
            )


def test_language_tone_and_extras_are_closed() -> None:
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'name': 'a', 'voice': 'male', 'language': 'hi', 'tone': 'gentle', 'diaryLink': True}
        )
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'name': 'a', 'voice': 'male', 'language': 'en', 'tone': 'cold', 'diaryLink': True}
        )
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {
                'name': 'a',
                'voice': 'male',
                'language': 'en',
                'tone': 'direct',
                'diaryLink': True,
                'x': 1,
            }
        )
