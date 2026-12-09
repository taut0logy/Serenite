import json
import sys
from typing import Any, cast

from assistant.http.routes import create_app


def build() -> str:
    app = create_app(cast(Any, None), cast(Any, lambda: None), cast(Any, None), cast(Any, None))
    return json.dumps(app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + '\n'


if __name__ == '__main__':
    sys.stdout.buffer.write(build().encode())
