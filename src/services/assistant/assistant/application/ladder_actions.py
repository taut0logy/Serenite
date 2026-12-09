from collections.abc import Callable
from datetime import UTC, datetime
from uuid import UUID

from assistant.application.ladder_ports import AlertContacts, LadderStore
from assistant.application.ports import SafetyView
from assistant.domain.ladder import LadderState, Publish, next_state, stop_countdown
from assistant.domain.levels import Level


def view_of(state: LadderState) -> SafetyView:
    running = state.countdown == 'running' and state.level < 3
    return SafetyView(
        level=state.level,
        resources=state.level >= 1,
        responderOffered=state.level >= 2,
        countdownEndsAt=state.ends_at if running else None,
        contactsAlerted=True if state.alerted else None,
    )


class Ladder:
    def __init__(
        self,
        store: LadderStore,
        alert: AlertContacts,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self.store, self.alert, self.clock = store, alert, clock

    async def reach(self, user_id: str, conversation_id: UUID, level: Level) -> SafetyView:
        now = self.clock()
        async with self.store.transaction() as tx:
            state, actions = next_state(await tx.load(user_id), level, now)
            await tx.save(user_id, conversation_id, state)
            for action in actions:
                if isinstance(action, Publish):
                    await tx.publish(user_id, action.level, now)
        return view_of(state)

    async def not_now(self, user_id: str, conversation_id: UUID) -> None:
        async with self.store.transaction() as tx:
            stopped = stop_countdown(await tx.load(user_id))
            if stopped is not None:
                await tx.save(user_id, conversation_id, stopped)
                await tx.log_alert(user_id, 'stopped', self.clock())
