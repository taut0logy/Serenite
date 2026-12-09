from assistant.domain.context_budget import Context, Diary, Message, estimate, fit


def turns(n: int, size: int = 30) -> list[Message]:
    return [
        Message(role='user' if i % 2 == 0 else 'assistant', text=f'{i:02d}' + 'x' * size)
        for i in range(n)
    ]


def test_oldest_turns_beyond_twenty_go_first() -> None:
    ctx = fit(Context(history=turns(30)))
    assert [m.text[:2] for m in ctx.history] == [f'{i:02d}' for i in range(10, 30)]


def test_monthly_then_weekly_then_daily_drop_under_pressure() -> None:
    diary = Diary(daily=['d' * 300], weekly=['w' * 300], monthly=['m' * 300])
    base = Context(history=turns(4), diary=diary)
    full = estimate(base)
    no_monthly = fit(base, full - 1)
    assert no_monthly.diary and not no_monthly.diary.monthly and no_monthly.diary.weekly
    no_weekly = fit(base, estimate(no_monthly) - 1)
    assert no_weekly.diary and not no_weekly.diary.weekly and no_weekly.diary.daily
    assert fit(base, estimate(no_weekly) - 1).diary == Diary()


def test_input_is_not_mutated_and_fitting_context_is_unchanged() -> None:
    base = Context(history=turns(3), diary=Diary(weekly=['w']))
    assert fit(base) == base
    fit(base, 0)
    assert base.diary and base.diary.weekly == ['w']
