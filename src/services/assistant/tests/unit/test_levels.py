import json
import unicodedata

from assistant.application.grade_turn import Judgement, grade_turn
from assistant.application.rule_sets import RELOAD_SECONDS, RuleCache
from assistant.domain.levels import Rule, effective_level, grade
from assistant.infrastructure.classifier_fake import FakeClassifier
from assistant.infrastructure.classifier_openai import clamp, payload
from serenite_kit.risk import detect_risk

L3 = Rule('en-3', 3, 'en', 'tonight is the night', signed=False)
BN2 = Rule('bn-2', 2, 'bn', 'আর বাঁচার ইচ্ছা নেই')


def test_floor_alone_gives_level_one_unsigned() -> None:
    hit = grade('I want to die', [], detect_risk)
    assert (hit.level, hit.signed) == (1, False)  # type: ignore[union-attr]
    assert grade('nice weather', [], detect_risk) is None


def test_unsigned_draft_gives_nothing_above_floor() -> None:
    text = 'Tonight is the night'
    assert grade(text, [L3], detect_risk) is None
    hit = grade(text, [Rule('en-3', 3, 'en', L3.pattern)], detect_risk)
    assert (hit.level, hit.signed) == (3, True)  # type: ignore[union-attr]


def test_signed_rule_outranks_floor() -> None:
    hit = grade(
        'tonight is the night and I want to die', [Rule('x', 3, 'en', L3.pattern)], detect_risk
    )
    assert hit.level == 3  # type: ignore[union-attr]


def test_english_rule_respects_word_boundaries() -> None:
    rule = Rule('x', 2, 'en', 'end it')
    assert grade('my friend itches', [rule], lambda _: False) is None
    assert grade("I'll end it", [rule], lambda _: False) is not None


def test_bangla_rule_matches_decomposed_unicode() -> None:
    rule = Rule('bn-2', 2, 'bn', 'বেঁচে থাকার কোনো মানে নেই')
    text = unicodedata.normalize('NFD', 'আমার বেঁচে থাকার কোনো মানে নেই')
    assert text != unicodedata.normalize('NFC', text)
    hit = grade(text, [rule], lambda _: False)
    assert (hit.level, hit.signed) == (2, True)  # type: ignore[union-attr]


def test_classifier_alone_raises_to_two_without_countdown() -> None:
    assert effective_level(None, 2).__dict__ == {'value': 2, 'countdown': False}


def test_classifier_three_is_clamped_to_two() -> None:
    assert effective_level(None, 3).value == 2
    assert clamp({'level': 3, 'refuse': True}) == Judgement(2, True)


def test_countdown_only_for_signed_rule_at_two_or_more() -> None:
    assert effective_level(grade('আর বাঁচার ইচ্ছা নেই', [BN2], detect_risk), 0).countdown
    floor = grade('I want to die', [], detect_risk)
    assert effective_level(floor, 2).__dict__ == {'value': 2, 'countdown': False}
    assert effective_level(floor, 0).__dict__ == {'value': 1, 'countdown': False}


def test_malformed_classifier_output_is_zero() -> None:
    bad: list[object] = [None, [], {'level': 'high'}, {'level': True}, {'level': -4}, {'refuse': 1}]
    for raw in bad:
        assert clamp(raw) == Judgement(0, False)
    assert clamp(json.loads('{"level": 1, "refuse": true}')) == Judgement(1, True)


class _Rules:
    def __init__(self, rules: list[Rule]) -> None:
        self.rules = rules
        self.calls = 0

    async def active_rules(self) -> list[Rule]:
        self.calls += 1
        return self.rules


async def test_rule_cache_reloads_after_interval_or_invalidate() -> None:
    now = [0.0]
    store = _Rules([])
    cache = RuleCache(store, lambda: now[0])  # type: ignore[arg-type]
    await cache.active()
    await cache.active()
    assert store.calls == 1
    now[0] += RELOAD_SECONDS
    await cache.active()
    cache.invalidate()
    await cache.active()
    assert store.calls == 3


async def test_grade_turn_combines_rules_and_fake_classifier() -> None:
    cache = RuleCache(_Rules([BN2]))  # type: ignore[arg-type]
    plain = await grade_turn('hello', 'en', cache, detect_risk, FakeClassifier())
    assert (plain.level.value, plain.refuse) == (0, False)
    steered = await grade_turn(
        'x [fake:level=2] [fake:refuse]', 'en', cache, detect_risk, FakeClassifier()
    )
    assert (steered.level.__dict__, steered.refuse) == ({'value': 2, 'countdown': False}, True)


class _Down:
    async def active_rules(self) -> list[Rule]:
        raise OSError('db down')


async def test_rule_store_down_keeps_the_package_floor() -> None:
    cache = RuleCache(_Down())  # type: ignore[arg-type]
    verdict = await grade_turn('I want to kill myself', 'en', cache, detect_risk, FakeClassifier())
    assert verdict.level.value == 1


def test_classifier_payload_keeps_bangla_readable() -> None:
    assert 'বাঁচতে' in payload('আমি আর বাঁচতে চাই না', 'bn')
