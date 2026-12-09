import re

import pytest

from serenite_kit.contracts import CRISIS
from serenite_kit.risk import CRISIS_RESOURCES, detect_risk


@pytest.mark.parametrize(
    'text', ['I want to die', 'I don’t want to live anymore', 'আমি মরে যেতে চাই']
)
def test_detects(text: str) -> None:
    assert detect_risk(text)


def test_ignores_figures_of_speech() -> None:
    assert not detect_risk('I killed it at work')
    assert not detect_risk('আজ আমার দিনটা ভালো কেটেছে')


def test_patterns_compile_and_resources_load() -> None:
    for p in CRISIS['riskPatterns']:
        re.compile(p, re.IGNORECASE)
    assert CRISIS_RESOURCES
