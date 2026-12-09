from dataclasses import dataclass
from datetime import datetime
from typing import Literal, Protocol
from uuid import UUID

Channel = Literal['sms', 'email']
AddResult = Literal['ok', 'full', 'duplicate', 'blocked']
Answer = Literal['accept', 'decline', 'never']


def points(
    phone: str | None, email: str | None, sms_live: bool = True
) -> list[tuple[Channel, str]]:
    found: list[tuple[Channel, str]] = []
    if phone and sms_live:
        found.append(('sms', phone))
    if email:
        found.append(('email', email))
    return found


@dataclass(frozen=True)
class NewContact:
    name: str
    phone: str | None
    email: str | None
    sender_name: str
    locale: Literal['en', 'bn']

    def points(self, sms_live: bool = True) -> list[tuple[Channel, str]]:
        return points(self.phone, self.email, sms_live)


@dataclass(frozen=True)
class ContactView:
    id: UUID
    name: str
    channel: Channel
    state: str


@dataclass(frozen=True)
class Reach:
    contact_id: UUID
    locale: Literal['en', 'bn']
    sender_name: str
    phone: str | None
    email: str | None

    def points(self, sms_live: bool = True) -> list[tuple[Channel, str]]:
        return points(self.phone, self.email, sms_live)


class ContactStore(Protocol):
    async def add(
        self, user_id: str, contact: NewContact, token_hash: bytes, expires_at: datetime, limit: int
    ) -> tuple[AddResult, UUID]: ...
    async def of_user(self, user_id: str) -> list[ContactView]: ...
    async def remove(self, user_id: str, contact_id: UUID) -> bool: ...
    async def invite_sender(self, token_hash: bytes, now: datetime) -> str | None: ...
    async def answer(self, token_hash: bytes, now: datetime, answer: Answer) -> bool: ...
    async def targets(self, user_id: str, since: datetime, cap: int) -> list[Reach]: ...
    async def record_alert(
        self, user_id: str, contact_id: UUID, channels: list[Channel], now: datetime
    ) -> None: ...


class Messenger(Protocol):
    async def send(
        self, channel: Channel, to: str, template: str, locale: str, params: dict[str, str]
    ) -> None: ...
