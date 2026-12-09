from collections.abc import Awaitable, Callable
from datetime import datetime

from assistant.application.ladder_actions import view_of
from assistant.application.ladder_ports import AlertContacts, LadderStore
from assistant.application.ports import SafetyView
from assistant.domain.ladder import fire

Fired = Callable[[str, SafetyView], Awaitable[None]]


async def fire_due(store: LadderStore, alert: AlertContacts, now: datetime, on_fired: Fired) -> int:
    count = 0
    while True:
        async with store.transaction() as tx:
            claimed = await tx.claim_due(now)
            if claimed is None:
                return count
            user_id, conversation_id = claimed
            state, rose = fire(await tx.load(user_id))
            if state.countdown != 'fired':
                continue
            await tx.save(user_id, conversation_id, state)
            if rose:
                await tx.publish(user_id, 3, now)
            await alert.alert(user_id)
        count += 1
        await on_fired(user_id, view_of(state))
