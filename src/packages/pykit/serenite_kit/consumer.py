import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from typing import Any

from nats.aio.msg import Msg
from nats.js import JetStreamContext
from nats.js.errors import NotFoundError
from psycopg import AsyncConnection
from psycopg_pool import AsyncConnectionPool

from serenite_kit.envelope import parse_envelope

log = logging.getLogger('serenite')

Handler = Callable[[dict[str, Any], AsyncConnection], Awaitable[None]]


async def _dead_letter(js: JetStreamContext, msg: Msg, durable: str, reason: str) -> None:
    headers = {'Serenite-Dlq-Reason': reason, 'Serenite-Dlq-Subject': msg.subject}
    delay = 0.1
    while True:
        try:
            await js.publish(
                f'dlq.{durable}',
                msg.data,
                headers={**headers, 'Nats-Msg-Id': f'{durable}-{msg.metadata.sequence.stream}'},
            )
            await msg.ack()
            return
        except Exception:
            log.exception('dlq publish failed, retrying')
            await asyncio.sleep(delay)
            delay = min(delay * 2, 5.0)


async def _keep_alive(msg: Msg, every: float) -> None:
    while True:
        await asyncio.sleep(every)
        with contextlib.suppress(Exception):
            await msg.in_progress()


async def run_consumer(
    js: JetStreamContext,
    pool: AsyncConnectionPool[AsyncConnection],
    stream: str,
    durable: str,
    event_type: str,
    handler: Handler,
) -> None:
    try:
        info = await js.consumer_info(stream, durable)
    except NotFoundError as err:
        raise RuntimeError(f'consumer {durable} not found on stream {stream}') from err
    cfg = info.config
    if cfg.filter_subject != event_type:
        raise RuntimeError(f'consumer {durable} filters {cfg.filter_subject}, not {event_type}')
    max_deliver = cfg.max_deliver if cfg.max_deliver and cfg.max_deliver > 0 else 5
    backoff = cfg.backoff or []
    every = max(0.01, (backoff[0] if backoff else cfg.ack_wait or 30.0) / 2)
    sub = await js.pull_subscribe_bind(durable, stream)

    async def handle(msg: Msg) -> None:
        try:
            event = parse_envelope(msg.data, event_type, msg.subject)
        except ValueError as err:
            await _dead_letter(js, msg, durable, f'schema: {err}')
            return
        try:
            async with pool.connection() as conn:
                cur = await conn.execute(
                    'insert into kit.processed_event (event_id, consumer) values (%s, %s) '
                    'on conflict do nothing returning event_id',
                    (event['id'], durable),
                )
                if await cur.fetchone() is not None:
                    await handler(event, conn)
            await msg.ack()
        except Exception as err:
            log.exception('event handler failed', extra={'route': durable})
            attempt = msg.metadata.num_delivered
            if attempt >= max_deliver:
                await _dead_letter(js, msg, durable, f'handler: {type(err).__name__}')
            else:
                delay = backoff[min(attempt, len(backoff)) - 1] if backoff else None
                await msg.nak(delay=delay)

    while True:
        try:
            msgs = await sub.fetch(1, timeout=1)
        except TimeoutError:
            continue
        for msg in msgs:
            ticker = asyncio.create_task(_keep_alive(msg, every))
            try:
                await handle(msg)
            finally:
                ticker.cancel()
