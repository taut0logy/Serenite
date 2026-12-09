from assistant.application.ports import Store, not_found
from assistant.domain.persona import Persona


async def save_persona(store: Store, user_id: str, persona: Persona) -> None:
    async with store.transaction() as tx:
        await tx.put_persona(user_id, persona)


async def load_persona(store: Store, user_id: str) -> Persona:
    async with store.transaction() as tx:
        persona = await tx.get_persona(user_id)
    if persona is None:
        raise not_found()
    return persona
