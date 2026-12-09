import pytest
from pydantic import ValidationError

from assistant.domain.persona import Persona


def test_name_is_trimmed_and_bounded() -> None:
    ok = Persona(name='  Mira ', language='bn', tone='gentle', diaryLink=True)
    assert ok.name == 'Mira'
    for bad in ('', '   ', 'x' * 31):
        with pytest.raises(ValidationError):
            Persona(name=bad, language='en', tone='direct', diaryLink=False)


def test_language_tone_and_extras_are_closed() -> None:
    with pytest.raises(ValidationError):
        Persona.model_validate({'name': 'a', 'language': 'hi', 'tone': 'gentle', 'diaryLink': True})
    with pytest.raises(ValidationError):
        Persona.model_validate({'name': 'a', 'language': 'en', 'tone': 'cold', 'diaryLink': True})
    with pytest.raises(ValidationError):
        Persona.model_validate(
            {'name': 'a', 'language': 'en', 'tone': 'direct', 'diaryLink': True, 'x': 1}
        )
