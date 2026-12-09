import re
import unicodedata
from typing import Any

from serenite_kit.contracts import CRISIS

CRISIS_RESOURCES: list[dict[str, Any]] = CRISIS['resources']
_PATTERNS = [re.compile(p, re.IGNORECASE) for p in CRISIS['riskPatterns']]


def detect_risk(text: str) -> bool:
    normal = unicodedata.normalize('NFC', text).replace('‘', "'").replace('’', "'")
    return any(p.search(normal) for p in _PATTERNS)
