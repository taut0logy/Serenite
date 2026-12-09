import asyncio
import logging
from collections.abc import Callable
from datetime import UTC, datetime

from assistant.application.countdown import Fired, fire_due
from assistant.application.ladder_ports import AlertContacts, LadderStore

log = logging.getLogger('serenite')
POLL_S = 2.0


async def countdown_loop(
    store: LadderStore,
    alert: AlertContacts,
    on_fired: Fired,
    every: float = POLL_S,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> None:
    while True:
        try:
            await fire_due(store, alert, clock(), on_fired)
        except Exception:
            log.exception('countdown poll failed')
        await asyncio.sleep(every)
