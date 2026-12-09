import json
import re
from datetime import date
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
)

NOTES_MAX = 200
TEXT_MAX = 200
FADE_DAYS = 90
Kind = Literal['person', 'hard', 'helps', 'goal', 'plan']
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=TEXT_MAX)]
NoteId = Annotated[str, StringConstraints(min_length=1, max_length=40)]


def _iso(value: str) -> str:
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', value):
        raise ValueError('date')
    date.fromisoformat(value)
    return value


IsoDate = Annotated[str, AfterValidator(_iso)]


class Note(BaseModel):
    model_config = ConfigDict(extra='forbid')

    id: NoteId
    kind: Kind
    text: Text
    date: IsoDate | None = None
    source: Literal['seed', 'chat', 'diary', 'user'] = 'chat'
    lastReferenced: IsoDate
    archived: bool = False


class Notebook(BaseModel):
    model_config = ConfigDict(extra='forbid')

    notes: list[Note] = Field(default_factory=list, max_length=NOTES_MAX)

    def active(self) -> list[Note]:
        return [n for n in self.notes if not n.archived]


class Op(BaseModel):
    model_config = ConfigDict(extra='forbid')

    op: Literal['add', 'update', 'delete', 'none']
    id: NoteId | None = None
    kind: Kind | None = None
    text: Text | None = None
    date: IsoDate | None = None


def parse_ops(raw: str) -> tuple[list[Op], list[str]]:
    start, end = raw.find('{'), raw.rfind('}')
    data = json.loads(raw[start : end + 1]) if 0 <= start < end else None
    if not isinstance(data, dict):
        raise ValueError('ops')
    ops: list[Op] = []
    raw_ops = data.get('ops')
    for item in raw_ops if isinstance(raw_ops, list) else []:
        try:
            ops.append(Op.model_validate(item))
        except ValidationError:
            continue
    refs = data.get('referenced')
    return ops, [r for r in refs if isinstance(r, str)] if isinstance(refs, list) else []


def _add(notes: list[Note], op: Op, today: str) -> None:
    if op.kind is None or op.text is None:
        return
    if len(notes) >= NOTES_MAX:
        archived = [n for n in notes if n.archived]
        if not archived:
            return
        notes.remove(min(archived, key=lambda n: n.lastReferenced))
    when = op.date if op.kind == 'plan' else None
    notes.append(
        Note(id=uuid4().hex[:12], kind=op.kind, text=op.text, date=when, lastReferenced=today)
    )


def _update(notes: list[Note], op: Op, today: str) -> None:
    for i, note in enumerate(notes):
        if note.id == op.id:
            when = op.date if note.kind == 'plan' and op.date else note.date
            fresh = {'text': op.text or note.text, 'date': when, 'archived': False}
            notes[i] = note.model_copy(update={**fresh, 'lastReferenced': today})


def _fading(note: Note, today: date) -> bool:
    if note.kind == 'plan' and note.date and note.date >= today.isoformat():
        return False
    return (today - date.fromisoformat(note.lastReferenced)).days > FADE_DAYS


def apply_ops(notebook: Notebook, ops: list[Op], referenced: list[str], today: date) -> Notebook:
    stamp = today.isoformat()
    notes = [n.model_copy() for n in notebook.notes]
    for op in ops:
        if op.op == 'add':
            _add(notes, op, stamp)
        elif op.op == 'update':
            _update(notes, op, stamp)
        elif op.op == 'delete':
            notes = [n for n in notes if n.id != op.id]
    seen = set(referenced)
    notes = [
        n.model_copy(update={'lastReferenced': stamp, 'archived': False}) if n.id in seen else n
        for n in notes
    ]
    notes = [n.model_copy(update={'archived': True}) if _fading(n, today) else n for n in notes]
    return Notebook(notes=notes)
