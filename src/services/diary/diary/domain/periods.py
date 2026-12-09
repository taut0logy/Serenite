from datetime import date, timedelta
from typing import Literal

Kind = Literal['week', 'month']
EARLIEST = date(2000, 1, 1)


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def month_start(day: date) -> date:
    return day.replace(day=1)


def period_end(kind: Kind, start: date) -> date:
    if kind == 'week':
        return start + timedelta(days=6)
    return (start + timedelta(days=31)).replace(day=1) - timedelta(days=1)


def periods_of(day: date) -> list[tuple[Kind, date]]:
    return [('week', week_start(day)), ('month', month_start(day))]


def is_period_start(kind: Kind, day: date) -> bool:
    return day == (week_start(day) if kind == 'week' else month_start(day))


def valid_day(day: date, server_today: date) -> bool:
    return EARLIEST <= day <= server_today + timedelta(days=1)
