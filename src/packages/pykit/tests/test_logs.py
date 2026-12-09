import json
import logging

from serenite_kit.logs import JsonFormatter, install_uvicorn_error_filter


def test_uvicorn_error_logs_type_name_only() -> None:
    install_uvicorn_error_filter()
    log = logging.getLogger('uvicorn.error')
    seen: list[str] = []

    class Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            seen.append(JsonFormatter().format(record))

    log.addHandler(Capture())
    try:
        raise ValueError('secret-marker')
    except ValueError:
        log.exception('Exception in ASGI application secret-marker')
    line = json.loads(seen[0])
    assert line['error'] == 'ValueError'
    assert 'secret-marker' not in seen[0]
