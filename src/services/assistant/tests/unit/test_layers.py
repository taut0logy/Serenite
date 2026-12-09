import ast
from pathlib import Path

ROOT = Path(__file__).parents[2] / 'assistant'
BANNED = {
    'websockets',
    'fastapi',
    'starlette',
    'psycopg',
    'psycopg_pool',
    'nats',
    'httpx',
    'openai',
}
BANNED_KIT = {'db', 'outbox', 'consumer', 'app'}


def imports(path: Path) -> set[str]:
    found: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding='utf-8'))):
        if isinstance(node, ast.Import):
            found |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.add(node.module)
            if node.module == 'serenite_kit':
                found |= {f'serenite_kit.{a.name}' for a in node.names}
    return found


def test_inner_layers_import_no_framework_or_adapter() -> None:
    for layer in ('domain', 'application'):
        for path in (ROOT / layer).glob('*.py'):
            for name in imports(path):
                parts = name.split('.')
                assert parts[0] not in BANNED, (path.name, name)
                assert not (parts[0] == 'serenite_kit' and parts[1:2] and parts[1] in BANNED_KIT), (
                    path.name,
                    name,
                )
