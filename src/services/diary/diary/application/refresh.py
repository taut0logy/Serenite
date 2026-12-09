from datetime import date

from diary.application.ports import Tx
from diary.domain.periods import period_end, periods_of


async def refresh_day(tx: Tx, user_id: str, day: date) -> None:
    for kind, start in periods_of(day):
        await tx.refresh_period(user_id, kind, start, period_end(kind, start))
