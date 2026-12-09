import json
import time
from datetime import datetime
from typing import Any

from nats.aio.client import Client
from nats.aio.msg import Msg
from nats.aio.subscription import Subscription

from serenite_kit.contracts import SESSION_REVOKED
from serenite_kit.logs import get_logger


class SessionDenylist:
    def __init__(self) -> None:
        self._entries: dict[str, float] = {}

    def add(self, sid: str, until: float) -> None:
        now = time.time()
        self._entries = {k: v for k, v in self._entries.items() if v > now}
        self._entries[sid] = until

    def has(self, sid: str) -> bool:
        until = self._entries.get(sid)
        if until is None:
            return False
        if until > time.time():
            return True
        del self._entries[sid]
        return False


async def subscribe_revocations(nc: Client, denylist: SessionDenylist) -> Subscription:
    log = get_logger()

    async def on_msg(msg: Msg) -> None:
        try:
            data: Any = json.loads(msg.data)['data']
            sid = data['sessionId']
            if not isinstance(sid, str) or not sid:
                raise ValueError
            until = datetime.fromisoformat(data['expiresAt']).timestamp()
        except (ValueError, KeyError, TypeError):
            log.warning('invalid revocation')
            return
        denylist.add(sid, until)

    return await nc.subscribe(SESSION_REVOKED, cb=on_msg)
