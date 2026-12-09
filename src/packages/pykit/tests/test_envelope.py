import json

import pytest

from serenite_kit.envelope import build_envelope, new_event_id, parse_envelope

T = 'diary.entry.saved.v1'


def test_round_trip() -> None:
    env = build_envelope(T, 'diary', 'u1', 3, {'userId': 'u1', 'day': '2026-12-09'})
    assert env['time'].endswith('Z')
    assert parse_envelope(json.dumps(env).encode(), T, T) == env


def test_ids_increase() -> None:
    ids = [new_event_id() for _ in range(50)]
    assert ids == sorted(ids) and ids[0][14] == '7'


@pytest.mark.parametrize(
    ('mutate', 'delivered'),
    [({}, 'diary.entry.other.v1'), ({'source': 'auth'}, T), ({'type': 'diary.x.y.v1'}, T)],
)
def test_rejects_mismatch(mutate: dict[str, str], delivered: str) -> None:
    env = {**build_envelope(T, 'diary', 'u1', 1, {}), **mutate}
    with pytest.raises(ValueError):
        parse_envelope(json.dumps(env).encode(), T, delivered)
