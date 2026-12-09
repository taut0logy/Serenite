import pytest
from pydantic import ValidationError

from assistant.domain.persona import Persona


def test_name_is_trimmed_and_bounded() -> None:
    ok = Persona(name='  Mira ', voice='male', language='bn', tone='gentle', diaryLink=True)
    assert ok.name == 'Mira'
    for bad in ('', '   ', 'x' * 31):
        with pytest.raises(ValidationError):
            Persona(name=bad, voice='female', language='en', tone='direct', diaryLink=False)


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
