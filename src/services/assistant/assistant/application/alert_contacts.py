import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from assistant.application.contact_ports import Channel, ContactStore, Messenger, Reach

log = logging.getLogger('serenite')
ALERTS_PER_DAY = 3


class ContactsUnreachable(Exception):
    pass


class ContactAlerter:
    def __init__(
        self,
        store: ContactStore,
        messenger: Messenger,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        sms_live: bool = False,
    ) -> None:
        self._store, self._messenger, self._clock = store, messenger, clock
        self._sms_live = sms_live

    async def alert(self, user_id: str) -> int:
        now = self._clock()
        found = await self._store.targets(user_id, now - timedelta(days=1), ALERTS_PER_DAY)
        targets = [t for t in found if t.points(self._sms_live)]
        sent = 0
        for target in targets:
            try:
                if await self._alert_one(user_id, target, now):
                    sent += 1
            except Exception as exc:
                log.error('contact alert failed: %s', type(exc).__name__)
        if targets and not sent:
            # nobody was reached, so the countdown retries without sending anything twice
            raise ContactsUnreachable()
        return sent

    async def _alert_one(self, user_id: str, target: Reach, now: datetime) -> bool:
        done: list[Channel] = []
        for channel, to in target.points(self._sms_live):
            try:
                await self._messenger.send(
                    channel, to, 'contact_alert', target.locale, {'senderName': target.sender_name}
                )
                done.append(channel)
            except Exception as exc:
                log.error('contact alert send failed: %s', type(exc).__name__)
        if done:
            await self._store.record_alert(user_id, target.contact_id, done, now)
        return bool(done)
