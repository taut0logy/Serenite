import pytest

from assistant.domain.sentences import MAX_CHARS, SentenceSplitter


def split(*pieces: str) -> list[str]:
    splitter, out = SentenceSplitter(), []
    for piece in pieces:
        out += splitter.feed(piece)
    if rest := splitter.flush():
        out.append(rest)
    return out


@pytest.mark.parametrize(
    ('pieces', 'expected'),
    [
        (['I hear you. Tell me more? Yes! ok'], ['I hear you.', 'Tell me more?', 'Yes!', 'ok']),
        (['আমি আছি। বলুন', ' আরও।'], ['আমি আছি।', 'বলুন আরও।']),
        (
            ['It was 3.5 hours', ' and 10.', '5 more. Done'],
            ['It was 3.5 hours and 10.5 more.', 'Done'],
        ),
        (['Wait', '.', ' Really?!'], ['Wait.', 'Really?!']),
    ],
)
def test_split_keeps_ends_and_numbers(pieces: list[str], expected: list[str]) -> None:
    assert split(*pieces) == expected


def test_long_run_without_an_end_is_cut_at_a_space() -> None:
    parts = split('word ' * 200)
    assert len(parts) > 1 and all(len(p) <= MAX_CHARS for p in parts)
    assert ' '.join(parts).split() == ['word'] * 200
