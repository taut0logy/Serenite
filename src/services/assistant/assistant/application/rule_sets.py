import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from assistant.application.ports import AssistantError, not_found
from assistant.domain.levels import Rule

RELOAD_SECONDS = 10.0


@dataclass(frozen=True)
class RuleSetRow:
    version: int
    status: str
    entries: Sequence[Rule]
    createdBy: str
    createdAt: datetime
    signedBy: str | None
    signedAt: datetime | None


class RuleStore(Protocol):
    async def active_rules(self) -> list[Rule]: ...
    async def list_sets(self) -> list[RuleSetRow]: ...
    async def create_draft(self, entries: Sequence[Rule], user_id: str, request_id: str) -> int: ...
    async def sign_off(self, version: int, user_id: str, request_id: str) -> str | None: ...


class RuleProvider(Protocol):
    async def active(self) -> list[Rule]: ...


class RuleCache:
    def __init__(self, store: RuleStore, clock: Callable[[], float] = time.monotonic) -> None:
        self._store = store
        self._clock = clock
        self._rules: list[Rule] = []
        self._loaded = float('-inf')

    async def active(self) -> list[Rule]:
        if self._clock() - self._loaded >= RELOAD_SECONDS:
            try:
                self._rules = await self._store.active_rules()
            except Exception:
                # stale or empty rules still leave the package floor in force
                pass
            self._loaded = self._clock()
        return self._rules

    def invalidate(self) -> None:
        self._loaded = float('-inf')


async def sign_off(
    store: RuleStore, cache: RuleCache, version: int, user_id: str, request_id: str
) -> None:
    outcome = await store.sign_off(version, user_id, request_id)
    if outcome == 'missing':
        raise not_found()
    if outcome == 'not_draft':
        raise AssistantError('assistant.rule_set_not_draft', 409)
    cache.invalidate()
