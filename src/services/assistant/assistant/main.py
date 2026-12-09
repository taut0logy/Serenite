import asyncio
import contextlib
import os
import sys
from collections.abc import Awaitable, Callable, Mapping

import httpx
import nats
from fastapi import FastAPI

from assistant.application.alert_contacts import ContactAlerter
from assistant.application.contacts import Contacts
from assistant.application.grade_turn import Classifier
from assistant.application.ladder_actions import Ladder
from assistant.application.memory_pass import MemoryDeps
from assistant.application.ports import ChatModel
from assistant.application.rule_sets import RuleCache
from assistant.application.run_turn import TurnDeps
from assistant.application.voice_session import CompanionVoices, VoiceDeps
from assistant.config import load_env
from assistant.http.live_socket import LiveDeps
from assistant.http.routes import create_app
from assistant.infrastructure.classifier_fake import FakeClassifier
from assistant.infrastructure.consumers import on_support_closed, on_user_deleted, sweep_loop
from assistant.infrastructure.contact_crypto import ContactVault
from assistant.infrastructure.countdown_loop import countdown_loop
from assistant.infrastructure.model_fake import FakeChat
from assistant.infrastructure.notify_client import NotifyClient
from assistant.infrastructure.pg_contacts import PgContacts
from assistant.infrastructure.pg_ladder import PgLadder
from assistant.infrastructure.pg_rules import PgRules
from assistant.infrastructure.pg_store import PgStore
from assistant.infrastructure.pg_usage import PgUsage
from assistant.infrastructure.prompts import Prompts
from assistant.infrastructure.stt_fake import FakeStt
from assistant.infrastructure.tts_fake import FakeTts
from assistant.migrate import MIGRATIONS
from serenite_kit.app import install_jwks, require_user, run_apps
from serenite_kit.consumer import run_consumer
from serenite_kit.db import create_pool, ensure_kit_schema
from serenite_kit.denylist import SessionDenylist, subscribe_revocations
from serenite_kit.jwks import JwksKeySource
from serenite_kit.jwt_verify import UserTokenVerifier
from serenite_kit.migrate import migrate
from serenite_kit.outbox import OutboxRelay
from serenite_kit.risk import detect_risk
from serenite_kit.service_token import ServiceSigner

Closer = Callable[[], Awaitable[None]]


def make_providers() -> tuple[Classifier, ChatModel, list[Closer]]:
    kind = os.environ.get('ASSISTANT_PROVIDERS', 'fake')
    if kind not in ('fake', 'live'):
        raise SystemExit(f'ASSISTANT_PROVIDERS must be fake or live, not {kind}')
    if kind == 'fake':
        return FakeClassifier(), FakeChat(), []
    names = ('ASSISTANT_LLM_BASE_URL', 'ASSISTANT_LLM_API_KEY', 'ASSISTANT_CLASSIFIER_MODEL')
    for name in (*names, 'ASSISTANT_LLM_MODEL'):
        if not os.environ.get(name):
            raise SystemExit(f'{name} must be set when ASSISTANT_PROVIDERS=live')
    from assistant.infrastructure.classifier_openai import build_openai
    from assistant.infrastructure.model_openai import build_chat

    classifier, close_classifier = build_openai(*(os.environ[n] for n in names))
    env = os.environ
    chat, close_chat = build_chat(
        env['ASSISTANT_LLM_BASE_URL'], env['ASSISTANT_LLM_API_KEY'], env['ASSISTANT_LLM_MODEL']
    )
    return classifier, chat, [close_classifier, close_chat]


SONIOX_VOICES = CompanionVoices('Faisal', 'Layla')


def soniox_voices(env: Mapping[str, str]) -> CompanionVoices:
    return CompanionVoices(
        env.get('ASSISTANT_TTS_VOICE_MALE') or SONIOX_VOICES.male,
        env.get('ASSISTANT_TTS_VOICE_FEMALE') or SONIOX_VOICES.female,
    )


def make_voice() -> VoiceDeps:
    env = os.environ
    if env.get('ASSISTANT_PROVIDERS', 'fake') == 'fake':
        return VoiceDeps(FakeStt(), FakeTts(), CompanionVoices('fake-male', 'fake-female'))
    stt_name = env.get('ASSISTANT_STT_PROVIDER', 'soniox')
    tts_name = env.get('ASSISTANT_TTS_PROVIDER', 'soniox')
    if stt_name != 'soniox' or tts_name != 'soniox':
        raise SystemExit(f'unknown speech provider {stt_name}/{tts_name}')
    if not env.get('SONIOX_API_KEY'):
        raise SystemExit('SONIOX_API_KEY must be set when ASSISTANT_PROVIDERS=live')
    from assistant.infrastructure.stt_soniox import SonioxStt
    from assistant.infrastructure.tts_soniox import SonioxTts

    key = env['SONIOX_API_KEY']
    return VoiceDeps(
        SonioxStt(key, env.get('ASSISTANT_STT_MODEL', 'stt-rt-v5')),
        SonioxTts(key, env.get('ASSISTANT_TTS_MODEL', 'tts-rt-v2')),
        soniox_voices(env),
    )


async def main() -> None:
    load_env()
    classifier, chat, closers = make_providers()
    signer = ServiceSigner('assistant', os.environ['ASSISTANT_SIGNING_KEY'])
    pool = create_pool(os.environ['DATABASE_URL'])
    await pool.open()
    async with pool.connection() as conn:
        await ensure_kit_schema(conn)
        await migrate(conn, MIGRATIONS)
    nc = await nats.connect(
        os.environ['NATS_URL'],
        user='assistant',
        password=os.environ['NATS_PASSWORD'],
        inbox_prefix=b'_INBOX_assistant',
    )
    js = nc.jetstream()
    denylist = SessionDenylist()
    await subscribe_revocations(nc, denylist)
    http = httpx.AsyncClient(timeout=5)
    verifier = UserTokenVerifier(JwksKeySource(os.environ['AUTH_JWKS_URL'], http), denylist)
    store = PgStore(pool)
    rules = PgRules(pool)
    cache = RuleCache(rules)
    usage = PgUsage(pool)
    prompts = Prompts()
    contact_store = PgContacts(pool, ContactVault.from_env())
    notify = NotifyClient(http, os.environ['NOTIFY_INTERNAL_URL'], signer)
    sms_live = os.environ.get('ASSISTANT_SMS_LIVE', 'false') == 'true'
    contacts = ContactAlerter(contact_store, notify, sms_live=sms_live)
    contact_service = Contacts(
        contact_store, notify, usage, os.environ['ASSISTANT_PUBLIC_ORIGIN'], sms_live=sms_live
    )
    ladder_store = PgLadder(pool)
    ladder = Ladder(ladder_store, contacts)
    turns = TurnDeps(chat, classifier, cache, detect_risk, ladder, prompts, usage)
    live = LiveDeps(store, turns, ladder, verifier, denylist, make_voice())
    memory = MemoryDeps(store, chat, prompts, usage)
    relay = OutboxRelay(pool, js)
    relay.start()
    internal = FastAPI()
    install_jwks(internal, signer)

    async def ready() -> bool:
        return nc.is_connected and await store.ping()

    tasks = [
        asyncio.create_task(
            run_apps(
                create_app(
                    store,
                    require_user(verifier),
                    rules,
                    cache,
                    live,
                    memory,
                    contact_service,
                    usage=usage,
                ),
                internal,
                int(os.environ.get('ASSISTANT_PORT', '4110')),
                int(os.environ.get('ASSISTANT_INTERNAL_PORT', '4111')),
                ready,
            )
        ),
        asyncio.create_task(
            run_consumer(
                js, pool, 'AUTH', 'assistant-user-deleted', 'auth.user.deleted.v1', on_user_deleted
            )
        ),
        asyncio.create_task(
            run_consumer(
                js,
                pool,
                'GROUPS',
                'assistant-support-closed',
                'groups.support.closed.v1',
                on_support_closed,
            )
        ),
        asyncio.create_task(sweep_loop(store)),
        asyncio.create_task(countdown_loop(ladder_store, contacts, live.push_safety)),
    ]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await relay.stop()
        with contextlib.suppress(Exception):
            await nc.drain()
        await http.aclose()
        for close in closers:
            await close()
        await pool.close()


if __name__ == '__main__':
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
