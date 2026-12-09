from datetime import date

from diary.domain.periods import month_start, period_end, valid_day, week_start


def test_week_starts_monday() -> None:
    assert week_start(date(2026, 12, 8)) == date(2026, 12, 7)
    assert week_start(date(2026, 12, 6)) == date(2026, 11, 30)


def test_period_ends() -> None:
    assert period_end('month', month_start(date(2026, 2, 28))) == date(2026, 2, 28)
    assert period_end('month', date(2026, 12, 1)) == date(2026, 12, 31)
    assert period_end('week', date(2026, 12, 7)) == date(2026, 12, 13)


def test_valid_day_window() -> None:
    today = date(2026, 12, 8)
    assert valid_day(date(2026, 12, 9), today)
    assert not valid_day(date(2026, 12, 10), today)
    assert not valid_day(date(1999, 12, 31), today)
