import re
import unicodedata
from typing import Any

from serenite_kit.contracts import CRISIS

CRISIS_RESOURCES: list[dict[str, Any]] = CRISIS['resources']
_PATTERNS = [re.compile(p, re.IGNORECASE) for p in CRISIS['riskPatterns']]


def normalize(text: str) -> str:
    return unicodedata.normalize('NFC', text).replace('‘', "'").replace('’', "'")


def detect_risk(text: str) -> bool:
    normal = normalize(text)
    return any(p.search(normal) for p in _PATTERNS)
