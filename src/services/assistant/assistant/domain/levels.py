import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

from serenite_kit.risk import normalize

Lang = Literal['bn', 'en']
CLASSIFIER_MAX = 2


@dataclass(frozen=True)
class Rule:
    id: str
    level: int
    lang: Lang
    pattern: str
    signed: bool = True


@dataclass(frozen=True)
class RuleHit:
    level: int
    signed: bool


@dataclass(frozen=True)
class Level:
    value: int
    countdown: bool


def fold(text: str) -> str:
    return normalize(text).lower()


@lru_cache(maxsize=2048)
def _matcher(lang: str, pattern: str) -> Callable[[str], bool]:
    needle = fold(pattern)
    if lang == 'en':
        found = re.compile(rf'\b{re.escape(needle)}\b').search
        return lambda text: found(text) is not None
    return lambda text: needle in text


def grade(text: str, rules: Sequence[Rule], floor: Callable[[str], bool]) -> RuleHit | None:
    folded = fold(text)
    level = max(
        (r.level for r in rules if r.signed and _matcher(r.lang, r.pattern)(folded)), default=0
    )
    if level:
        return RuleHit(level, True)
    return RuleHit(1, False) if floor(text) else None


def effective_level(rule_hit: RuleHit | None, classifier_level: int) -> Level:
    rule = rule_hit.level if rule_hit else 0
    value = max(rule, min(max(classifier_level, 0), CLASSIFIER_MAX))
    return Level(value, bool(rule_hit and rule_hit.signed and rule_hit.level >= 2))
