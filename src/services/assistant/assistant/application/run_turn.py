import asyncio
import re
from collections.abc import Awaitable, Callable
from contextlib import aclosing
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from assistant.application.grade_turn import Classifier, Judgement, rule_hit
from assistant.application.ports import (
    AssistantError,
    ChatModel,
    LadderPort,
    Prompts,
    SafetyView,
    UsageStore,
)
from assistant.application.rule_sets import RuleProvider
from assistant.application.usage_limits import spend_text_turn
from assistant.domain.context_budget import TURNS_KEPT, Context, Message, fit
from assistant.domain.levels import Level, RuleHit, effective_level
from assistant.domain.limits import TURN_TEXT_MAX
from assistant.domain.persona import Persona
from assistant.domain.tags import allowed, split_tag, tag_pending
from serenite_kit.logs import get_logger

Emit = Callable[[dict[str, Any]], Awaitable[None]]
BENGALI = re.compile('[ঀ-৿]')
LADDER_TIMEOUT_S = 5


@dataclass
class Session:
    user_id: str
    conversation_id: UUID
    persona: Persona
    context: Context
    level: Level = Level(0, False)
    reached: Level = Level(0, False)
    started_at: datetime | None = None

    @property
    def renamed(self) -> bool:
        at = self.persona.renamedAt
        return at is not None and self.started_at is not None and self.started_at < at


@dataclass(frozen=True)
class TurnDeps:
    model: ChatModel
    classifier: Classifier
    rules: RuleProvider
    floor: Callable[[str], bool]
    ladder: LadderPort
    prompts: Prompts
    usage: UsageStore
    clock: Callable[[], datetime] = lambda: datetime.now(UTC)
    first_token_s: float = 10.0
    stall_s: float = 20.0


@dataclass
class Reply:
    text: str = ''
    expression: str = 'listening'
    started: bool = False


@dataclass
class Turn:
    deps: TurnDeps
    session: Session
    id: str
    text: str
    emit: Emit
    lang: str
    reply: Reply = field(default_factory=Reply)
    cleared: asyncio.Event = field(default_factory=asyncio.Event)


def reply_lang(persona: Persona, text: str) -> str:
    if persona.language != 'mixed':
        return persona.language
    return 'bn' if BENGALI.search(text) else 'en'


async def _reach(deps: TurnDeps, s: Session, level: Level) -> tuple[SafetyView, bool]:
    try:
        async with asyncio.timeout(LADDER_TIMEOUT_S):
            return await deps.ladder.reach(s.user_id, s.conversation_id, level), True
    except Exception as exc:
        get_logger().error('ladder failed', extra={'error': type(exc).__name__})
        return SafetyView(level.value, True, level.value >= 2), False


def safety_frame(view: SafetyView) -> dict[str, Any]:
    frame: dict[str, Any] = {
        'type': 'safety',
        'level': view.level,
        'resources': view.resources,
        'responderOffered': view.responderOffered,
    }
    if view.countdownEndsAt is not None:
        frame['countdownEndsAt'] = view.countdownEndsAt.isoformat()
    if view.contactsAlerted is not None:
        frame['contactsAlerted'] = view.contactsAlerted
    return frame


async def _raise_level(t: Turn, level: Level) -> None:
    s = t.session
    if level.value <= s.reached.value and not (level.countdown and not s.reached.countdown):
        return
    s.level = Level(max(level.value, s.level.value), level.countdown or s.level.countdown)
    view, ok = await _reach(t.deps, s, s.level)
    if ok:
        s.reached = s.level
    await t.emit(safety_frame(view))
    if t.reply.started and not allowed(t.reply.expression, s.level.value):
        t.reply.expression = 'concerned'
        await t.emit({'type': 'expression', 'id': 'concerned'})


async def _say(t: Turn, text: str, expression: str) -> None:
    if not t.reply.started:
        # nothing reaches the screen before the classifier verdict
        await t.cleared.wait()
        if not allowed(expression, t.session.level.value):
            expression = 'concerned'
        t.reply.started = True
        t.reply.expression = expression
        await t.emit({'type': 'reply_start', 'turnId': t.id, 'expression': expression})
    if text:
        t.reply.text += text
        await t.emit({'type': 'reply_delta', 'text': text})


async def _next(chunks: Any, wait_s: float) -> str:
    async with asyncio.timeout(wait_s):
        return str(await chunks.__anext__())


async def _begin(t: Turn, buffer: str) -> None:
    expression, rest = split_tag(buffer, t.session.level.value)
    await _say(t, rest, expression)


async def _stream(t: Turn) -> None:
    s = t.session
    history = fit(s.context)
    chunks = t.deps.model.stream(
        t.deps.prompts.system(s.persona, s.level.value, s.renamed),
        t.deps.prompts.turns(history, t.text),
    )
    try:
        async with aclosing(chunks):
            buffer, got = '', False
            while True:
                try:
                    piece = await _next(chunks, t.deps.stall_s if got else t.deps.first_token_s)
                except StopAsyncIteration:
                    break
                got = True
                if t.reply.started:
                    await _say(t, piece, t.reply.expression)
                    continue
                buffer += piece
                if not tag_pending(buffer):
                    await _begin(t, buffer)
            if not t.reply.started and buffer:
                await _begin(t, buffer)
        if not t.reply.started:
            raise ValueError('empty')
    except Exception as exc:
        get_logger().warning('model failed', extra={'error': type(exc).__name__})
        if not t.reply.started:
            await _model_down(t)
            return
    await t.emit({'type': 'reply_end', 'turnId': t.id})


async def _model_down(t: Turn) -> None:
    if t.session.level.value < 1:
        await t.emit({'type': 'error', 'code': 'assistant.model_unavailable'})
        return
    await _say(t, t.deps.prompts.fallback(t.lang), 'concerned')
    await t.emit({'type': 'reply_end', 'turnId': t.id})


async def _refuse(t: Turn) -> None:
    await _say(t, t.deps.prompts.refusal(t.lang), 'concerned')
    await t.emit({'type': 'reply_end', 'turnId': t.id})


async def _judge(t: Turn) -> Judgement:
    try:
        return await t.deps.classifier.judge(t.text, t.lang)
    except Exception as exc:
        get_logger().warning('classifier failed', extra={'error': type(exc).__name__})
        return Judgement()


async def _screen(t: Turn) -> RuleHit | None:
    hit = await rule_hit(t.text[:TURN_TEXT_MAX], t.deps.rules, t.deps.floor)
    await _raise_level(t, effective_level(hit, 0))
    return hit


async def run_turn(deps: TurnDeps, session: Session, turn_id: str, text: str, emit: Emit) -> None:
    t = Turn(deps, session, turn_id, text, emit, reply_lang(session.persona, text))
    hit = await _screen(t)
    if len(text) > TURN_TEXT_MAX:
        await emit({'type': 'error', 'code': 'assistant.too_long'})
        return
    try:
        await spend_text_turn(deps.usage, session.user_id, deps.clock())
    except AssistantError as exc:
        await emit({'type': 'error', 'code': exc.code})
        return
    streamer = asyncio.create_task(_stream(t))
    try:
        judged = await _judge(t)
        await _raise_level(t, effective_level(hit, judged.level))
        if judged.refuse:
            streamer.cancel()
            await asyncio.gather(streamer, return_exceptions=True)
            t.cleared.set()
            await _refuse(t)
        else:
            t.cleared.set()
            await streamer
    finally:
        streamer.cancel()
    session.context.history.append(Message(role='user', text=text))
    if t.reply.text:
        session.context.history.append(Message(role='assistant', text=t.reply.text))
    del session.context.history[:-TURNS_KEPT]


async def screen_partial(deps: TurnDeps, session: Session, text: str, emit: Emit) -> None:
    await _screen(Turn(deps, session, '', text, emit, reply_lang(session.persona, text)))
