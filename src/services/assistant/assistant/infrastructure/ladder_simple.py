from uuid import UUID

from assistant.application.ports import SafetyView
from assistant.domain.levels import Level


class SimpleLadder:
    async def reach(self, user_id: str, conversation_id: UUID, level: Level) -> SafetyView:
        return SafetyView(level.value, level.value >= 1, level.value >= 2)

    async def not_now(self, user_id: str, conversation_id: UUID) -> None:
        return None
