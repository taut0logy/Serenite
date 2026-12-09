from datetime import UTC, datetime

from assistant.domain.persona import Persona
from assistant.infrastructure.prompts import Prompts

SEED = {'name': 'Rina', 'voice': 'female', 'language': 'en', 'tone': 'gentle', 'diaryLink': False}


def test_alt_name_and_rename_lines_appear_only_when_they_apply() -> None:
    plain = Prompts().system(Persona.model_validate(SEED), 0)
    assert 'You are Rina' in plain and 'Rina or' not in plain and 'renamed' not in plain
    persona = Persona.model_validate(
        {**SEED, 'nameAlt': 'রিনা', 'previousName': 'Serenite', 'renamedAt': datetime.now(UTC)}
    )
    assert 'Rina or রিনা' in Prompts().system(persona, 0)
    assert 'renamed' not in Prompts().system(persona, 0)
    assert 'renamed you from Serenite to Rina' in Prompts().system(persona, 0, True)
