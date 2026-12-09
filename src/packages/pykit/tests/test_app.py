import asyncio
import socket

import httpx
from fastapi import FastAPI

from serenite_kit.app import run_apps


def free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return int(s.getsockname()[1])


async def test_readyz_follows_ready_and_healthz_is_ok() -> None:
    state = {'ready': False}

    async def ready() -> bool:
        return state['ready']

    pub, internal, p1, p2 = FastAPI(), FastAPI(), free_port(), free_port()
    task = asyncio.create_task(run_apps(pub, internal, p1, p2, ready))
    base = f'http://127.0.0.1:{p2}'
    try:
        async with httpx.AsyncClient() as c:
            for _ in range(50):
                try:
                    assert (await c.get(f'{base}/healthz')).status_code == 200
                    break
                except httpx.ConnectError:
                    await asyncio.sleep(0.1)
            assert (await c.get(f'{base}/readyz')).status_code == 503
            state['ready'] = True
            assert (await c.get(f'{base}/readyz')).status_code == 200
            assert (await c.get(f'http://127.0.0.1:{p1}/healthz')).status_code == 404
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
