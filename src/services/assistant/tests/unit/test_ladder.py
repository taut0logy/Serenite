from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from assistant.domain.ladder import (
    COUNTDOWN,
    AlertContacts,
    LadderState,
    OfferResponder,
    OpenThread,
    Publish,
    StartCountdown,
    fire,
    next_state,
    stop_countdown,
)
from assistant.domain.levels import Level

T0 = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
CLASSIFIED = Level(2, False)
SIGNED = Level(2, True)
CRITICAL = Level(3, True)


def kinds(actions: Sequence[object]) -> list[type]:
    return [type(a) for a in actions]


def test_classifier_only_level_two_opens_thread_without_countdown() -> None:
    state, actions = next_state(LadderState(), CLASSIFIED, T0)
    assert {OpenThread, OfferResponder, Publish} <= set(kinds(actions))
    assert StartCountdown not in kinds(actions)
    assert state.countdown is None


def test_signed_level_two_starts_a_120_second_countdown() -> None:
    state, actions = next_state(LadderState(), SIGNED, T0)
    assert StartCountdown(T0 + COUNTDOWN) in actions
    assert (state.countdown, state.ends_at) == ('running', T0 + timedelta(seconds=120))


def test_signed_hit_after_classifier_level_two_still_starts_countdown() -> None:
    state, _ = next_state(LadderState(), CLASSIFIED, T0)
    state, actions = next_state(state, SIGNED, T0 + timedelta(seconds=5))
    assert StartCountdown in kinds(actions)
    assert Publish not in kinds(actions)


def test_level_three_alerts_at_once_and_replaces_a_running_countdown() -> None:
    state, _ = next_state(LadderState(), SIGNED, T0)
    state, actions = next_state(state, CRITICAL, T0 + timedelta(seconds=10))
    assert AlertContacts in kinds(actions)
    assert Publish(3) in actions
    assert state.ends_at == T0 + timedelta(seconds=10)


def test_repeated_level_two_publishes_once_and_never_restarts_the_countdown() -> None:
    state, first = next_state(LadderState(), SIGNED, T0)
    state, second = next_state(state, SIGNED, T0 + timedelta(minutes=5))
    assert Publish in kinds(first)
    assert Publish not in kinds(second) and StartCountdown not in kinds(second)


def test_never_steps_down_and_stopped_countdown_stays_stopped() -> None:
    state, _ = next_state(LadderState(), SIGNED, T0)
    stopped = stop_countdown(state)
    assert stopped is not None
    state, actions = next_state(stopped, Level(1, False), T0 + timedelta(seconds=30))
    assert state.level == 2 and state.countdown == 'stopped'
    assert Publish not in kinds(actions)
    state, actions = next_state(state, SIGNED, T0 + timedelta(seconds=40))
    assert StartCountdown not in kinds(actions)


def test_resets_after_24_hours_without_a_level_two_hit() -> None:
    state, _ = next_state(LadderState(), SIGNED, T0)
    state, actions = next_state(state, Level(1, False), T0 + timedelta(hours=24))
    assert state.level == 1
    assert Publish(1) in actions


def test_level_three_countdown_cannot_be_stopped() -> None:
    state, _ = next_state(LadderState(), CRITICAL, T0)
    assert stop_countdown(state) is None


def test_fire_raises_to_three_once() -> None:
    state, _ = next_state(LadderState(), SIGNED, T0)
    fired, rose = fire(state)
    assert (fired.level, fired.alerted, fired.countdown, rose) == (3, True, 'fired', True)
    assert fire(fired) == (fired, False)
