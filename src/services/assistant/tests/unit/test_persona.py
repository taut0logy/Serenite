import pytest
from pydantic import ValidationError

from assistant.domain.persona import Persona


def test_companion_is_one_of_the_two_fixed_names() -> None:
    for ok in ('faisal', 'layla'):
        assert Persona(companion=ok, language='bn', tone='gentle', diaryLink=True).companion == ok
    for bad in ('', 'Layla', 'Mira'):
        with pytest.raises(ValidationError):
            Persona.model_validate(
                {'companion': bad, 'language': 'en', 'tone': 'direct', 'diaryLink': False}
            )
    with pytest.raises(ValidationError):
        Persona.model_validate({'name': 'Mira', 'language': 'en', 'tone': 'direct', 'diaryLink': 1})


def test_language_tone_and_extras_are_closed() -> None:
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'companion': 'layla', 'language': 'hi', 'tone': 'gentle', 'diaryLink': True}
        )
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'companion': 'layla', 'language': 'en', 'tone': 'cold', 'diaryLink': True}
        )
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'companion': 'layla', 'language': 'en', 'tone': 'direct', 'diaryLink': True, 'x': 1}
        )
