from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

from assistant.application.rule_sets import RuleProvider
from assistant.domain.levels import Level, effective_level, grade


@dataclass(frozen=True)
class Judgement:
    level: int = 0
    refuse: bool = False


class Classifier(Protocol):
    async def judge(self, text: str, lang: str) -> Judgement: ...


@dataclass(frozen=True)
class Verdict:
    level: Level
    refuse: bool


async def grade_turn(
    text: str,
    lang: str,
    rules: RuleProvider,
    floor: Callable[[str], bool],
    classifier: Classifier,
) -> Verdict:
    hit = grade(text, await rules.active(), floor)
    judged = await classifier.judge(text, lang)
    return Verdict(effective_level(hit, judged.level), judged.refuse)
