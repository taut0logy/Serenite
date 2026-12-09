import json
from importlib.resources import files
from typing import Any

CONTRACTS: dict[str, Any] = json.loads(
    files('serenite_kit').joinpath('contracts.json').read_text(encoding='utf-8')
)
ROLES: frozenset[str] = frozenset(CONTRACTS['roles'])
SESSION_REVOKED = 'auth.session.revoked.v1'
POLICY: dict[str, Any] = CONTRACTS['policy']
POLICIES: dict[str, Any] = CONTRACTS['policies']
CRISIS: dict[str, Any] = CONTRACTS['crisis']
