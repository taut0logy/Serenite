from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from assistant.domain.levels import Level

COUNTDOWN = timedelta(seconds=120)
RESET_AFTER = timedelta(hours=24)


@dataclass(frozen=True)
class LadderState:
    level: int = 0
    last_hit: datetime | None = None
    countdown: str | None = None
    ends_at: datetime | None = None
    alerted: bool = False


@dataclass(frozen=True)
class ShowResources:
    pass


@dataclass(frozen=True)
class OfferResponder:
    pass


@dataclass(frozen=True)
class OpenThread:
    pass


@dataclass(frozen=True)
class StartCountdown:
    ends_at: datetime


@dataclass(frozen=True)
class AlertContacts:
    pass


@dataclass(frozen=True)
class Publish:
    level: int


Action = ShowResources | OfferResponder | OpenThread | StartCountdown | AlertContacts | Publish


def _expired(state: LadderState, now: datetime) -> bool:
    return state.last_hit is not None and now - state.last_hit >= RESET_AFTER


def next_state(state: LadderState, level: Level, now: datetime) -> tuple[LadderState, list[Action]]:
    if _expired(state, now):
        state = LadderState()
    value = level.value
    if value < 1:
        return state, []
    rise = value > state.level
    actions: list[Action] = [ShowResources()]
    if value >= 2:
        actions.append(OfferResponder())
        if state.level < 2:
            actions.append(OpenThread())
    if rise:
        actions.append(Publish(value))
    new = replace(
        state,
        level=max(state.level, value),
        last_hit=now if rise or value >= 2 else state.last_hit,
    )
    if rise and value >= 3:
        actions.append(AlertContacts())
        new = replace(new, countdown='running', ends_at=now)
    elif value == 2 and level.countdown and state.countdown is None:
        ends_at = now + COUNTDOWN
        actions.append(StartCountdown(ends_at))
        new = replace(new, countdown='running', ends_at=ends_at)
    return new, actions


def stop_countdown(state: LadderState) -> LadderState | None:
    if state.countdown != 'running' or state.level >= 3:
        return None
    return replace(state, countdown='stopped')


def fire(state: LadderState) -> tuple[LadderState, bool]:
    if state.countdown != 'running':
        return state, False
    return replace(state, level=3, countdown='fired', alerted=True), state.level < 3
