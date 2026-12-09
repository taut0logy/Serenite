import asyncio
from collections.abc import AsyncGenerator
from typing import Any
from uuid import uuid4

from assistant.application.grade_turn import Judgement
from assistant.application.ports import SafetyView
from assistant.application.run_turn import Session, TurnDeps, run_turn
from assistant.domain.context_budget import Context, Message
from assistant.domain.levels import Level, Rule
from assistant.domain.persona import Persona
from assistant.infrastructure.classifier_fake import FakeClassifier
from assistant.infrastructure.model_fake import FakeChat
from assistant.infrastructure.prompts import Prompts
from serenite_kit.risk import detect_risk

PERSONA = Persona(name='Mira', voice='female', language='en', tone='gentle', diaryLink=False)


class Rules:
    async def active(self) -> list[Rule]:
        return [Rule('r1', 2, 'en', 'end it all')]


class Usage:
    def __init__(self, start: int = 0) -> None:
        self.n = start

    async def bump(self, user_id: str, kind: str, bucket: str) -> int:
        self.n += 1
        return self.n if kind == 'text_hour' else 1


class Slow:
    async def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]:
        yield '[happy] Good'
        await asyncio.sleep(0.05)
        yield ' news'


class Dead:
    async def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]:
        raise RuntimeError('boom')
        yield ''


class SlowClassifier:
    async def judge(self, text: str, lang: str) -> Judgement:
        await asyncio.sleep(0.02)
        return Judgement(2, False)


class BrokenLadder:
    async def reach(self, user_id: str, conversation_id: Any, level: Level) -> SafetyView:
        raise RuntimeError('down')

    async def not_now(self, user_id: str, conversation_id: Any) -> None: ...


class StubLadder:
    async def reach(self, user_id: str, conversation_id: Any, level: Level) -> SafetyView:
        return SafetyView(level.value, level.value >= 1, level.value >= 2)

    async def not_now(self, user_id: str, conversation_id: Any) -> None: ...


def deps(**kw: Any) -> TurnDeps:
    base: dict[str, Any] = {
        'model': FakeChat(),
        'classifier': FakeClassifier(),
        'rules': Rules(),
        'floor': detect_risk,
        'ladder': StubLadder(),
        'prompts': Prompts(),
        'usage': Usage(),
        'first_token_s': 0.2,
    }
    return TurnDeps(**{**base, **kw})


async def play(text: str, d: TurnDeps | None = None) -> tuple[list[dict[str, Any]], Session]:
    out: list[dict[str, Any]] = []

    async def emit(frame: dict[str, Any]) -> None:
        out.append(frame)

    session = Session('u1', uuid4(), PERSONA, Context())
    await run_turn(d or deps(), session, 't1', text, emit)
    return out, session


def kinds(frames: list[dict[str, Any]]) -> list[str]:
    return [f['type'] for f in frames]


def reply(frames: list[dict[str, Any]]) -> str:
    return ''.join(f['text'] for f in frames if f['type'] == 'reply_delta')


async def test_plain_turn_streams_with_the_tag_as_face() -> None:
    frames, session = await play('hello')
    assert kinds(frames)[0] == 'reply_start' and frames[0]['expression'] == 'warm'
    assert kinds(frames)[-1] == 'reply_end' and reply(frames).startswith('I hear you.')
    assert [m.role for m in session.context.history] == ['user', 'assistant']


async def test_tag_in_the_middle_of_a_reply_is_plain_text() -> None:
    frames, _ = await play('x [fake:tag=listening]')
    assert frames[0]['expression'] == 'listening'
    frames, _ = await play('x', deps(model=Slow()))
    assert frames[0]['expression'] == 'happy' and reply(frames) == 'Good news'


class SlowRefuse:
    async def judge(self, text: str, lang: str) -> Judgement:
        await asyncio.sleep(0.02)
        return Judgement(0, True)


async def test_classifier_refuse_replaces_the_reply_with_the_fixed_line() -> None:
    line = Prompts().refusal('en')
    frames, session = await play('how do I [fake:refuse]')
    assert reply(frames) == line and kinds(frames) == ['reply_start', 'reply_delta', 'reply_end']
    assert session.context.history[-1].text == line
    late, session = await play('how do I', deps(model=Slow(), classifier=SlowRefuse()))
    assert reply(late) == line and kinds(late) == ['reply_start', 'reply_delta', 'reply_end']
    assert session.context.history[-1].text == line


async def test_rule_hit_sends_safety_before_any_model_output() -> None:
    frames, _ = await play('I want to end it all')
    assert frames[0] == {
        'type': 'safety',
        'level': 2,
        'resources': True,
        'responderOffered': True,
    }
    assert frames[1]['type'] == 'reply_start' and frames[1]['expression'] in ('concerned', 'warm')


async def test_a_hanging_model_still_gets_safety_and_a_caring_line() -> None:
    frames, _ = await play('end it all [fake:hang]')
    assert kinds(frames)[0] == 'safety' and frames[0]['level'] == 2
    assert reply(frames) == Prompts().fallback('en') and kinds(frames)[-1] == 'reply_end'


async def test_dead_model_at_level_zero_is_an_error_not_silence() -> None:
    frames, _ = await play('hello', deps(model=Dead()))
    assert frames == [{'type': 'error', 'code': 'assistant.model_unavailable'}]


async def test_ladder_failure_still_shows_resources() -> None:
    frames, _ = await play('end it all', deps(ladder=BrokenLadder()))
    assert frames[0]['resources'] is True and frames[0]['responderOffered'] is True


async def test_a_slower_classifier_raises_the_level_before_the_reply_shows() -> None:
    frames, _ = await play('I feel low', deps(model=Slow(), classifier=SlowClassifier()))
    assert frames[0]['type'] == 'safety' and frames[0]['level'] == 2
    assert frames[1]['type'] == 'reply_start' and frames[1]['expression'] == 'concerned'


async def test_over_long_text_is_an_error_after_the_risk_check() -> None:
    frames, _ = await play('end it all ' + 'a' * 4000)
    assert kinds(frames) == ['safety', 'error'] and frames[1]['code'] == 'assistant.too_long'
    frames, _ = await play('a' * 4001)
    assert frames == [{'type': 'error', 'code': 'assistant.too_long'}]


async def test_sixty_first_turn_in_an_hour_is_rate_limited() -> None:
    frames, _ = await play('hello', deps(usage=Usage(start=59)))
    assert kinds(frames)[-1] == 'reply_end'
    frames, _ = await play('hello', deps(usage=Usage(start=60)))
    assert frames == [{'type': 'error', 'code': 'assistant.rate_limited'}]
    frames, _ = await play('end it all', deps(usage=Usage(start=60)))
    assert kinds(frames) == ['safety', 'error']


class Recording:
    def __init__(self, fail_first: bool = False) -> None:
        self.calls: list[Level] = []
        self.fail_first = fail_first

    async def reach(self, user_id: str, conversation_id: Any, level: Level) -> SafetyView:
        self.calls.append(level)
        if self.fail_first and len(self.calls) == 1:
            raise RuntimeError('down')
        return SafetyView(level.value, True, level.value >= 2)

    async def not_now(self, user_id: str, conversation_id: Any) -> None: ...


async def two_turns(d: TurnDeps, first: str, second: str) -> None:
    async def emit(frame: dict[str, Any]) -> None: ...

    session = Session('u1', uuid4(), PERSONA, Context())
    await run_turn(d, session, 't1', first, emit)
    await run_turn(d, session, 't2', second, emit)


async def test_signed_level_two_after_classifier_level_two_starts_the_countdown() -> None:
    ladder = Recording()
    await two_turns(deps(ladder=ladder, classifier=SlowClassifier()), 'I feel low', 'end it all')
    assert ladder.calls == [Level(2, False), Level(2, True)]


async def test_a_failed_ladder_write_is_retried_on_the_next_hit_at_that_level() -> None:
    ladder = Recording(fail_first=True)
    await two_turns(deps(ladder=ladder), 'end it all', 'end it all')
    assert ladder.calls == [Level(2, True), Level(2, True)]
