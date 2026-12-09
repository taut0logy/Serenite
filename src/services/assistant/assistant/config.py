import os
from pathlib import Path


def load_env(path: Path = Path('.env')) -> None:
    if not path.is_file():
        return
    for line in path.read_text(encoding='utf-8').splitlines():
        key, sep, value = line.partition('=')
        if sep and not line.startswith('#'):
            os.environ.setdefault(key.strip(), value.strip())
