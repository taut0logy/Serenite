import pytest
from pydantic import ValidationError

from diary.domain.record import Record


def test_six_themes_are_trimmed_lowercased_and_deduplicated() -> None:
    r = Record(summary='s', themes=['A', 'a', 'b', 'c', 'd', 'e', 'f'])
    assert r.themes == ['a', 'b', 'c', 'd', 'e']


def test_long_theme_and_numeric_mood_are_rejected() -> None:
    with pytest.raises(ValidationError):
        Record(summary='s', themes=['x' * 40])
    with pytest.raises(ValidationError):
        Record.model_validate({'summary': 's', 'mood': 7})
