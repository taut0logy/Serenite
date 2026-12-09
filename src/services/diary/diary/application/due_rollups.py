from datetime import date, timedelta

from diary.application.ports import Store
from diary.domain.limits import DUE_MAX
from diary.domain.periods import Kind, period_end


async def due_rollups(
    store: Store, user_id: str, today: date, server_today: date
) -> list[tuple[Kind, date]]:
    today = min(max(today, server_today - timedelta(days=1)), server_today + timedelta(days=1))
    async with store.transaction() as tx:
        # Only the current week and month can start by today and not have ended.
        rows = await tx.unrolled_periods(user_id, today, DUE_MAX + 2)
    return [(k, s) for k, s in rows if period_end(k, s) < today][:DUE_MAX]
