from datetime import UTC, datetime
from uuid import UUID, uuid4

from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from assistant.application.contact_ports import (
    AddResult,
    Answer,
    Channel,
    ContactView,
    NewContact,
    Reach,
)
from assistant.infrastructure.contact_crypto import ContactVault
from serenite_kit.envelope import build_envelope
from serenite_kit.outbox import enqueue

STATES = {'accept': 'accepted', 'decline': 'declined', 'never': 'blocked'}
TARGETS = """select c.id, c.locale, c.key_id, c.sealed from contacts c
  where c.user_id = %s and c.state = 'accepted'
  and (select count(*) from alert_log a where a.contact_id = c.id::text
    and a.kind = 'alerted' and a.at > %s) < %s order by c.created_at"""


def _aad(user_id: str, contact_id: UUID) -> str:
    return f'{user_id}:{contact_id}'


class PgContacts:
    def __init__(self, pool: AsyncConnectionPool[AsyncConnection], vault: ContactVault) -> None:
        self._pool, self._vault = pool, vault

    async def add(
        self, user_id: str, contact: NewContact, token_hash: bytes, expires_at: datetime, limit: int
    ) -> tuple[AddResult, UUID]:
        contact_id = uuid4()
        phone = self._vault.blind('phone', contact.phone) if contact.phone else None
        email = self._vault.blind('email', contact.email) if contact.email else None
        key_id, sealed = self._vault.seal(
            _aad(user_id, contact_id),
            {
                'name': contact.name,
                'phone': contact.phone,
                'email': contact.email,
                'senderName': contact.sender_name,
            },
        )
        async with self._pool.connection() as conn, conn.transaction():
            await conn.execute('select pg_advisory_xact_lock(hashtextextended(%s, 1))', (user_id,))
            cur = await conn.execute('select count(*) from contacts where user_id = %s', (user_id,))
            row = await cur.fetchone()
            assert row
            if row[0] >= limit:
                return 'full', contact_id
            idx = [i for i in (phone, email) if i]
            cur = await conn.execute(
                'select exists (select 1 from contact_blocks where idx = any(%s))', (idx,)
            )
            row = await cur.fetchone()
            assert row
            if row[0]:
                return 'blocked', contact_id
            cur = await conn.execute(
                'select exists (select 1 from contacts where user_id = %s '
                'and (phone_idx = any(%s) or email_idx = any(%s)))',
                (user_id, idx, idx),
            )
            row = await cur.fetchone()
            assert row
            if row[0]:
                return 'duplicate', contact_id
            channel = 'sms' if contact.phone else 'email'
            await conn.execute(
                'insert into contacts (id, user_id, channel, locale, key_id, sealed, '
                'phone_idx, email_idx) values (%s, %s, %s, %s, %s, %s, %s, %s)',
                (contact_id, user_id, channel, contact.locale, key_id, sealed, phone, email),
            )
            await conn.execute(
                'insert into contact_invites (token_hash, contact_id, expires_at) '
                'values (%s, %s, %s)',
                (token_hash, contact_id, expires_at),
            )
        return 'ok', contact_id

    async def of_user(self, user_id: str) -> list[ContactView]:
        async with self._pool.connection() as conn:
            cur = await conn.execute(
                'select id, channel, state, key_id, sealed from contacts '
                'where user_id = %s order by created_at',
                (user_id,),
            )
            rows = await cur.fetchall()
        return [
            ContactView(
                cid, self._vault.open(kid, _aad(user_id, cid), sealed)['name'], channel, state
            )
            for cid, channel, state, kid, sealed in rows
        ]

    async def remove(self, user_id: str, contact_id: UUID) -> bool:
        async with self._pool.connection() as conn:
            cur = await conn.execute(
                'delete from contacts where id = %s and user_id = %s', (contact_id, user_id)
            )
            return cur.rowcount == 1

    async def invite_sender(self, token_hash: bytes, now: datetime) -> str | None:
        async with self._pool.connection() as conn:
            cur = await conn.execute(
                'select c.user_id, c.id, c.key_id, c.sealed from contact_invites i '
                'join contacts c on c.id = i.contact_id where i.token_hash = %s '
                'and i.used_at is null and i.expires_at > %s',
                (token_hash, now),
            )
            row = await cur.fetchone()
        if row is None:
            return None
        user_id, cid, kid, sealed = row
        return str(self._vault.open(kid, _aad(user_id, cid), sealed)['senderName'])

    async def answer(self, token_hash: bytes, now: datetime, answer: Answer) -> bool:
        async with self._pool.connection() as conn, conn.transaction():
            cur = await conn.execute(
                'update contact_invites set used_at = %s where token_hash = %s '
                'and used_at is null and expires_at > %s returning contact_id',
                (now, token_hash, now),
            )
            row = await cur.fetchone()
            if row is None:
                return False
            cur = await conn.execute(
                'update contacts set state = %s where id = %s returning phone_idx, email_idx',
                (STATES[answer], row[0]),
            )
            idx = await cur.fetchone()
            if answer == 'never' and idx:
                for value in (i for i in idx if i):
                    await conn.execute(
                        'insert into contact_blocks (idx) values (%s) on conflict do nothing',
                        (value,),
                    )
            return True

    async def targets(self, user_id: str, since: datetime, cap: int) -> list[Reach]:
        async with self._pool.connection() as conn:
            cur = await conn.execute(TARGETS, (user_id, since, cap))
            rows = await cur.fetchall()
        out: list[Reach] = []
        for cid, locale, kid, sealed in rows:
            data = self._vault.open(kid, _aad(user_id, cid), sealed)
            out.append(Reach(cid, locale, data['senderName'], data['phone'], data['email']))
        return out

    async def record_alert(
        self, user_id: str, contact_id: UUID, channels: list[Channel], now: datetime
    ) -> None:
        at = now.astimezone(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
        async with self._pool.connection() as conn, conn.transaction():
            cur = await conn.execute(
                'insert into alert_log (user_id, contact_id, kind, at) '
                "values (%s, %s, 'alerted', %s) returning id",
                (user_id, str(contact_id), now),
            )
            row = await cur.fetchone()
            assert row
            for channel in channels:
                data = {
                    'userId': user_id,
                    'contactId': str(contact_id),
                    'channel': channel,
                    'at': at,
                }
                await enqueue(
                    conn,
                    build_envelope(
                        'assistant.contact.alerted.v1', 'assistant', user_id, row[0], data
                    ),
                )
