from contextlib import asynccontextmanager
from datetime import date
from typing import Any
from uuid import UUID

from diary.application.ports import EntryRow


class FakeTx:
    def __init__(self) -> None:
        self.entries: dict[UUID, EntryRow] = {}
        self.refreshed: list[tuple[str, date]] = []
        self.events: list[tuple[date, int]] = []
        self.unrolled: list[tuple[str, date]] = []
        self.asked_up_to: date | None = None

    async def get_entry(self, user_id: str, entry_id: UUID) -> EntryRow | None:
        return self.entries.get(entry_id)

    async def insert_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: Any
    ) -> bool:
        self.entries[entry_id] = EntryRow(entry_id, day, 1, entry, record)
        return True

    async def update_entry(
        self, user_id: str, entry_id: UUID, day: date, entry: str, record: Any
    ) -> int:
        old = self.entries[entry_id]
        self.entries[entry_id] = EntryRow(entry_id, day, old.revision + 1, entry, record)
        return old.revision + 1

    async def refresh_period(self, user_id: str, kind: str, start: date, end: date) -> None:
        self.refreshed.append((kind, start))

    async def enqueue_saved(self, user_id: str, day: date, revision: int) -> None:
        self.events.append((day, revision))

    async def unrolled_periods(self, user_id: str, up_to: date, limit: int) -> list[Any]:
        self.asked_up_to = up_to
        return [p for p in self.unrolled if p[1] <= up_to]


class FakeStore:
    def __init__(self) -> None:
        self.tx = FakeTx()

    @asynccontextmanager
    async def transaction(self):  # type: ignore[no-untyped-def]
        yield self.tx
