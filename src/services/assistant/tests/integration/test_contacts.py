import base64
import json
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import pytest
from conftest import Keys, token
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from psycopg_pool import AsyncConnectionPool

from assistant.application.alert_contacts import ContactAlerter, ContactsUnreachable
from assistant.application.contacts import Contacts
from assistant.application.rule_sets import RuleCache
from assistant.http.routes import create_app
from assistant.infrastructure.contact_crypto import ContactVault
from assistant.infrastructure.notify_client import NotifyClient
from assistant.infrastructure.pg_contacts import PgContacts
from assistant.infrastructure.pg_rules import PgRules
from assistant.infrastructure.pg_store import PgStore
from assistant.infrastructure.pg_usage import PgUsage
from serenite_kit.app import require_user
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.problems import install_problems
from serenite_kit.service_token import ServiceSigner

KEY = base64.b64encode(b'k' * 32).decode()
IDX = base64.b64encode(b'i' * 32).decode()
URL = '/v1/assistant/contacts'
INVITE = '/v1/assistant/contact-invites'
H = token('alice')


class Notify:
    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []
        self.fail: set[str] = set()

    def handle(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert request.headers['authorization'].startswith('Bearer ')
        if body['to'] in self.fail:
            return httpx.Response(500)
        self.sent.append(body)
        return httpx.Response(202)

    def link_token(self) -> str:
        invites = [m for m in self.sent if m['template'] == 'contact_invite']
        return str(invites[-1]['params']['link']).rsplit('/', 1)[1]


class Env:
    def __init__(self, client: httpx.AsyncClient, notify: Notify, alerter: ContactAlerter) -> None:
        self.client, self.notify, self.alerter = client, notify, alerter

    async def add(self, phone: str | None = None, email: str | None = None, **extra: Any) -> Any:
        body = {'name': 'Rina', 'senderName': 'your friend Sam', 'acknowledged': True, **extra}
        body |= {k: v for k, v in (('phone', phone), ('email', email)) if v}
        return await self.client.post(URL, json=body, headers=H)

    async def accept(self, phone: str, answer: str = 'accept') -> str:
        assert (await self.add(phone)).status_code == 201
        token_ = self.notify.link_token()
        res = await self.client.post(f'{INVITE}/{token_}', json={'answer': answer})
        assert res.status_code == 204
        return token_


@pytest.fixture
async def env(pool: AsyncConnectionPool) -> AsyncIterator[Env]:
    notify = Notify()
    der = Ed25519PrivateKey.generate().private_bytes(
        serialization.Encoding.DER,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    http = httpx.AsyncClient(transport=httpx.MockTransport(notify.handle))
    messenger = NotifyClient(
        http, 'http://notify', ServiceSigner('assistant', base64.b64encode(der).decode())
    )
    store = PgContacts(pool, ContactVault({'k1': KEY}, 'k1', IDX))
    rules = PgRules(pool)
    contacts = Contacts(store, messenger, PgUsage(pool), 'http://web', sms_live=True)
    app = create_app(
        PgStore(pool),
        require_user(UserTokenVerifier(Keys())),
        rules,
        RuleCache(rules),
        contacts=contacts,
        usage=PgUsage(pool),
    )
    install_problems(app)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url='http://assistant'
    ) as client:
        yield Env(client, notify, ContactAlerter(store, messenger, sms_live=True))
    await http.aclose()


async def test_limits_validation_and_duplicates(env: Env) -> None:
    assert (await env.add('+8801711111111', acknowledged=False)).status_code == 422
    assert (await env.add()).status_code == 422
    assert (await env.add('01711111111')).status_code == 422
    assert (await env.add('+8801711111111')).status_code == 201
    assert (await env.add('+880 171-111-1111')).status_code == 409
    assert (await env.add(email='a@x.org')).status_code == 201
    assert (await env.add(email='b@x.org')).status_code == 201
    full = await env.add(email='c@x.org')
    assert full.status_code == 422 and full.json()['code'] == 'assistant.contacts_full'
    rows = (await env.client.get(URL, headers=H)).json()['contacts']
    assert [(r['name'], r['channel'], r['state']) for r in rows] == [
        ('Rina', 'sms', 'invited'),
        ('Rina', 'email', 'invited'),
        ('Rina', 'email', 'invited'),
    ]
    assert (await env.client.get(URL, headers=token('bob'))).json() == {'contacts': []}


async def test_invites_per_day_are_capped(env: Env) -> None:
    for i in range(5):
        res = await env.add(email=f'x{i}@x.org')
        await env.client.delete(f'{URL}/{res.json()["id"]}', headers=H)
    assert (await env.add(email='late@x.org')).status_code == 429


async def test_stored_contact_is_ciphertext(env: Env, pool: AsyncConnectionPool) -> None:
    await env.add('+8801722222222', 'sam@secret.org')
    async with pool.connection() as conn:
        cur = await conn.execute('select sealed, phone_idx, email_idx from contacts')
        row = await cur.fetchone()
        dump = await (await conn.execute('select contacts::text from contacts')).fetchone()
    assert row and dump
    for needle in (b'8801722222222', b'secret.org', b'Rina', b'Sam'):
        assert needle not in bytes(row[0]) and needle not in bytes(row[1] + row[2])
        assert needle.decode() not in dump[0]
    assert sorted(m['channel'] for m in env.notify.sent) == ['email', 'sms']


async def test_invite_token_is_single_use_and_expires(env: Env, pool: AsyncConnectionPool) -> None:
    await env.add('+8801733333333')
    t = env.notify.link_token()
    assert (await env.client.get(f'{INVITE}/{t}')).json() == {'senderName': 'your friend Sam'}
    assert (await env.client.get(f'{INVITE}/wrong')).status_code == 404
    bad = await env.client.post(f'{INVITE}/{t}', json={'answer': 'maybe'})
    assert bad.status_code == 422
    assert (await env.client.post(f'{INVITE}/{t}', json={'answer': 'accept'})).status_code == 204
    assert (await env.client.get(f'{INVITE}/{t}')).status_code == 404
    assert (await env.client.post(f'{INVITE}/{t}', json={'answer': 'accept'})).status_code == 404
    await env.add('+8801744444444')
    late = env.notify.link_token()
    async with pool.connection() as conn:
        await conn.execute(
            'update contact_invites set expires_at = %s', (datetime.now(UTC) - timedelta(days=1),)
        )
    assert (await env.client.get(f'{INVITE}/{late}')).status_code == 404
    assert (await env.client.post(f'{INVITE}/{late}', json={'answer': 'accept'})).status_code == 404


async def test_never_blocks_the_contact_for_good(env: Env) -> None:
    await env.accept('+8801755555555', 'never')
    rows = (await env.client.get(URL, headers=H)).json()['contacts']
    assert rows[0]['state'] == 'blocked'
    await env.client.delete(f'{URL}/{rows[0]["id"]}', headers=H)
    again = await env.add('+8801755555555')
    assert again.status_code == 409 and again.json()['code'] == 'assistant.contact_unavailable'
    assert (await env.client.delete(f'{URL}/{rows[0]["id"]}', headers=H)).status_code == 404


async def test_only_accepted_contacts_are_alerted_three_times_a_day(
    env: Env, pool: AsyncConnectionPool
) -> None:
    await env.accept('+8801766666666')
    await env.accept('+8801777777777', 'decline')
    await env.accept('+8801788888888', 'never')
    env.notify.sent.clear()
    for _ in range(3):
        assert await env.alerter.alert('alice') == 1
    assert await env.alerter.alert('alice') == 0
    assert await env.alerter.alert('bob') == 0
    alerts = env.notify.sent
    assert len(alerts) == 3 and {m['to'] for m in alerts} == {'+8801766666666'}
    assert all(
        m['template'] == 'contact_alert' and m['params'] == {'senderName': 'your friend Sam'}
        for m in alerts
    )
    async with pool.connection() as conn:
        cur = await conn.execute(
            "select envelope->'data' from kit.outbox_event "
            "where type = 'assistant.contact.alerted.v1'"
        )
        events = [r[0] for r in await cur.fetchall()]
        log = await (await conn.execute('select count(*) from alert_log')).fetchone()
    assert len(events) == 3 and log and log[0] == 3
    assert {e['channel'] for e in events} == {'sms'} and set(events[0]) == {
        'userId',
        'contactId',
        'channel',
        'at',
    }


async def test_one_failing_contact_does_not_stop_the_others(env: Env) -> None:
    await env.accept('+8801811111111')
    await env.accept('+8801822222222')
    env.notify.sent.clear()
    env.notify.fail = {'+8801811111111'}
    assert await env.alerter.alert('alice') == 1
    assert [m['to'] for m in env.notify.sent] == ['+8801822222222']
    env.notify.fail = set()
    assert await env.alerter.alert('alice') == 2


async def test_both_channels_are_used_when_both_exist(env: Env) -> None:
    assert (await env.add('+8801833333333', 'mum@x.org')).status_code == 201
    await env.client.post(f'{INVITE}/{env.notify.link_token()}', json={'answer': 'accept'})
    env.notify.sent.clear()
    assert await env.alerter.alert('alice') == 1
    assert [m['channel'] for m in env.notify.sent] == ['sms', 'email']


async def test_no_contact_reached_raises_so_the_countdown_retries(env: Env) -> None:
    await env.accept('+8801811111111')
    env.notify.fail = {'+8801811111111'}
    with pytest.raises(ContactsUnreachable):
        await env.alerter.alert('alice')
    env.notify.fail = set()
    assert await env.alerter.alert('alice') == 1
