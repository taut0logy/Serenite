import re
from typing import Literal, get_args

Expression = Literal[
    'neutral',
    'warm',
    'happy',
    'encouraging',
    'listening',
    'thinking',
    'concerned',
    'serious',
    'speaking',
]
POOL: frozenset[str] = frozenset(get_args(Expression))
CAREFUL: frozenset[str] = frozenset({'listening', 'concerned', 'serious', 'warm'})
TAG_WINDOW = 24
_TAG = re.compile(r'\s*\[([A-Za-z]{1,16})\]\s*')


def allowed(expression: str, level: int) -> bool:
    return expression in (CAREFUL if level >= 1 else POOL)


def settle(expression: str, level: int) -> Expression:
    if allowed(expression, level):
        return expression  # type: ignore[return-value]
    return 'concerned'


def tag_pending(buffer: str) -> bool:
    head = buffer.lstrip()
    return head.startswith('[') and ']' not in head and len(buffer) < TAG_WINDOW


def split_tag(first_chunk: str, level: int) -> tuple[Expression, str]:
    found = _TAG.match(first_chunk[:TAG_WINDOW])
    if not found:
        return 'listening', first_chunk
    name = found.group(1).lower()
    rest = first_chunk[found.end() :]
    return (settle(name, level) if name in POOL else 'listening'), rest
