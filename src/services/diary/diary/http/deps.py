from fastapi import Request

from diary.application.ports import DiaryError, Precondition


def etag(revision: int) -> str:
    return f'"{revision}"'


def preconditions(request: Request) -> Precondition:
    if request.headers.get('if-none-match') == '*':
        return Precondition(create=True)
    raw = request.headers.get('if-match', '').strip().strip('"')
    if raw.isascii() and raw.isdigit():
        return Precondition(revision=int(raw))
    raise DiaryError('diary.precondition_required', 428)
