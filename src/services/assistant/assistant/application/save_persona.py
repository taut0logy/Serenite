from datetime import datetime

from assistant.application.ports import AssistantError, Store, UsageStore, not_found
from assistant.application.usage_limits import spend_rename
from assistant.domain.names import NameInvalid, NameReserved, clean_name
from assistant.domain.persona import Persona, PersonaSettings


def _clean(raw: str, field: str, *, optional: bool = False) -> str:
    try:
        return clean_name(raw, optional=optional)
    except NameReserved:
        raise AssistantError('assistant.name_reserved', 422, field=field) from None
    except NameInvalid:
        raise AssistantError('assistant.name_invalid', 422, field=field) from None


async def save_persona(
    store: Store, usage: UsageStore, user_id: str, settings: PersonaSettings, now: datetime
) -> Persona:
    async with store.transaction() as tx:
        old = await tx.get_persona(user_id)
    renamed = old is not None and old.name != settings.name
    name = _clean(settings.name, 'name') if old is None or renamed else settings.name
    alt = _clean(settings.nameAlt, 'nameAlt', optional=True)
    if renamed:
        await spend_rename(usage, user_id, now)
    persona = Persona(**{**settings.model_dump(), 'name': name, 'nameAlt': alt})
    if old is not None:
        persona.previousName, persona.renamedAt = old.previousName, old.renamedAt
        if renamed:
            persona.previousName, persona.renamedAt = old.name, now
    async with store.transaction() as tx:
        await tx.put_persona(user_id, persona)
    return persona


async def load_persona(store: Store, user_id: str) -> Persona:
    async with store.transaction() as tx:
        persona = await tx.get_persona(user_id)
    if persona is None:
        raise not_found()
    return persona
