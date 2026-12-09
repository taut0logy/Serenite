import base64
import hashlib
import logging
import secrets
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID

from assistant.application.contact_ports import (
    Answer,
    ContactStore,
    ContactView,
    Messenger,
    NewContact,
)
from assistant.application.ports import AssistantError, UsageStore, not_found

log = logging.getLogger('serenite')
MAX_CONTACTS = 3
INVITES_PER_DAY = 5
INVITE_TTL = timedelta(days=7)
ADD_ERRORS = {
    'full': AssistantError('assistant.contacts_full', 422),
    'duplicate': AssistantError('assistant.contact_exists', 409),
    'blocked': AssistantError('assistant.contact_unavailable', 409),
}


def hash_token(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


class Contacts:
    def __init__(
        self,
        store: ContactStore,
        messenger: Messenger,
        usage: UsageStore,
        origin: str,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        sms_live: bool = False,
    ) -> None:
        self._store, self._messenger, self._usage = store, messenger, usage
        self._origin, self._clock, self._sms_live = origin.rstrip('/'), clock, sms_live

    async def add(self, user_id: str, contact: NewContact) -> UUID:
        now = self._clock()
        if await self._usage.bump(user_id, 'invite_day', now.strftime('%Y%m%d')) > INVITES_PER_DAY:
            raise AssistantError('assistant.rate_limited', 429)
        token = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b'=').decode()
        result, contact_id = await self._store.add(
            user_id, contact, hash_token(token), now + INVITE_TTL, MAX_CONTACTS
        )
        if result != 'ok':
            raise ADD_ERRORS[result]
        params = {
            'senderName': contact.sender_name,
            'link': f'{self._origin}/contact-invite/{token}',
        }
        reached = False
        for channel, to in contact.points(self._sms_live):
            try:
                await self._messenger.send(channel, to, 'contact_invite', contact.locale, params)
                reached = True
            except Exception as exc:
                log.error('contact invite failed: %s', type(exc).__name__)
        if not reached:
            await self._store.remove(user_id, contact_id)
            raise AssistantError('assistant.invite_failed', 502)
        return contact_id

    async def list_for(self, user_id: str) -> list[ContactView]:
        return await self._store.of_user(user_id)

    async def remove(self, user_id: str, contact_id: UUID) -> None:
        if not await self._store.remove(user_id, contact_id):
            raise not_found()

    async def invite_sender(self, token: str) -> str:
        sender = await self._store.invite_sender(hash_token(token), self._clock())
        if sender is None:
            raise not_found()
        return sender

    async def answer(self, token: str, answer: Answer) -> None:
        if not await self._store.answer(hash_token(token), self._clock(), answer):
            raise not_found()
