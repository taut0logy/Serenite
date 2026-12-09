import pytest

from assistant.domain.tags import split_tag, tag_pending


@pytest.mark.parametrize(
    ('chunk', 'level', 'want'),
    [
        ('[happy] Great!', 0, ('happy', 'Great!')),
        ('hello [serious]', 0, ('listening', 'hello [serious]')),
        ('[wobbly] Hi', 0, ('listening', 'Hi')),
        ('No tag here', 0, ('listening', 'No tag here')),
        ('[happy] Great!', 1, ('concerned', 'Great!')),
        ('[serious] I am here', 2, ('serious', 'I am here')),
        ('  [warm]hi', 1, ('warm', 'hi')),
        ('x' * 30 + '[happy]', 0, ('listening', 'x' * 30 + '[happy]')),
    ],
)
def test_split_tag(chunk: str, level: int, want: tuple[str, str]) -> None:
    assert split_tag(chunk, level) == want


def test_partial_tag_waits_for_more() -> None:
    assert tag_pending('[ser')
    assert not tag_pending('[serious] ok')
    assert not tag_pending('hello')
