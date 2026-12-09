import json
import sys
from typing import Any, cast

from assistant.application.contacts import Contacts
from assistant.application.memory_pass import MemoryDeps
from assistant.http.routes import create_app


def build() -> str:
    none: Any = None
    app = create_app(
        none,
        cast(Any, lambda: None),
        none,
        none,
        None,
        cast(Any, MemoryDeps(none, none, none, none)),
        Contacts(none, none, none, ''),
        usage=none,
    )
    return json.dumps(app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + '\n'


if __name__ == '__main__':
    sys.stdout.buffer.write(build().encode())
