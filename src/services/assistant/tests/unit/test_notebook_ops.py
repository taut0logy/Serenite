from datetime import date

import pytest

from assistant.domain.notebook_ops import Note, Notebook, Op, apply_ops, parse_ops

TODAY = date(2026, 12, 9)


def note(i: int, last: str = '2026-12-01', **kw: object) -> Note:
    return Note.model_validate(
        {'id': f'n{i}', 'kind': 'goal', 'text': 'x', 'lastReferenced': last, **kw}
    )


def test_add_update_delete_and_reference() -> None:
    book = Notebook(notes=[note(1), note(2), note(3, last='2026-10-01')])
    ops = [
        Op(op='add', kind='plan', text='Presentation', date='2026-12-12'),
        Op(op='update', id='n1', text='new text'),
        Op(op='delete', id='n2'),
    ]
    out = apply_ops(book, ops, ['n3'], TODAY)
    by_id = {n.id: n for n in out.notes}
    assert 'n2' not in by_id
    assert by_id['n1'].text == 'new text' and by_id['n1'].lastReferenced == '2026-12-09'
    assert by_id['n3'].lastReferenced == '2026-12-09' and not by_id['n3'].archived
    added = next(n for n in out.notes if n.kind == 'plan')
    assert added.date == '2026-12-12' and added.source == 'chat'


def test_a_201st_note_is_rejected() -> None:
    book = Notebook(notes=[note(i) for i in range(200)])
    out = apply_ops(book, [Op(op='add', kind='goal', text='one more')], [], TODAY)
    assert len(out.notes) == 200 and all(n.text == 'x' for n in out.notes)


def test_full_notebook_makes_room_by_dropping_the_oldest_archived_note() -> None:
    notes = [note(i) for i in range(199)] + [note(999, last='2026-01-01', archived=True)]
    out = apply_ops(Notebook(notes=notes), [Op(op='add', kind='goal', text='fresh')], [], TODAY)
    assert len(out.notes) == 200 and 'n999' not in {n.id for n in out.notes}


def test_unreferenced_notes_fade_after_ninety_days_but_open_plans_stay() -> None:
    old = '2026-08-01'
    book = Notebook(notes=[note(1, last=old), note(2, last=old, kind='plan', date='2026-12-20')])
    out = apply_ops(book, [], [], TODAY)
    assert [n.archived for n in out.notes] == [True, False]
    assert Notebook(notes=out.notes).active()[0].id == 'n2'


def test_parse_rejects_unknown_kind_long_text_and_bad_dates() -> None:
    raw = (
        'noise {"ops": [{"op":"add","kind":"secret","text":"a"},'
        '{"op":"add","kind":"goal","text":"' + 'a' * 201 + '"},'
        '{"op":"add","kind":"plan","text":"b","date":"12/12/2026"},'
        '{"op":"add","kind":"helps","text":"ok"}], "referenced": ["n1", 5]} trailing'
    )
    ops, refs = parse_ops(raw)
    assert [o.text for o in ops] == ['ok'] and refs == ['n1']


def test_parse_junk_raises() -> None:
    with pytest.raises(ValueError):
        parse_ops('not json at all')
