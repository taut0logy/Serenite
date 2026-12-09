from datetime import datetime

from assistant.application.ports import AssistantError, Store, not_found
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
    store: Store, user_id: str, settings: PersonaSettings, now: datetime
) -> Persona:
    alt = _clean(settings.nameAlt, 'nameAlt', optional=True)
    async with store.transaction() as tx:
        old = await tx.get_persona(user_id)
        keep = old is not None and settings.name == old.name
        name = settings.name if keep else _clean(settings.name, 'name')
        persona = Persona(**{**settings.model_dump(), 'name': name, 'nameAlt': alt})
        if old is not None:
            persona.previousName, persona.renamedAt = old.previousName, old.renamedAt
            if name != old.name:
                await spend_rename(tx, user_id, now)
                persona.previousName, persona.renamedAt = old.name, now
        await tx.put_persona(user_id, persona)
    return persona


async def load_persona(store: Store, user_id: str) -> Persona:
    async with store.transaction() as tx:
        persona = await tx.get_persona(user_id)
    if persona is None:
        raise not_found()
    return persona
