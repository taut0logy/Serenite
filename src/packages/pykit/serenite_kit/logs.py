import json
import logging
import sys
from datetime import UTC, datetime

FIELDS = ('request_id', 'route', 'status', 'duration_ms', 'error')


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line: dict[str, object] = {
            'time': datetime.fromtimestamp(record.created, UTC).isoformat(),
            'level': record.levelname.lower(),
            'msg': record.getMessage(),
        }
        for f in FIELDS:
            if hasattr(record, f):
                line[f] = getattr(record, f)
        return json.dumps(line)


def get_logger(name: str = 'serenite') -> logging.Logger:
    log = logging.getLogger(name)
    if not log.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonFormatter())
        log.addHandler(handler)
        log.setLevel(logging.INFO)
        log.propagate = False
    return log


class _TypeOnly(logging.Filter):
    # Uvicorn logs tracebacks and messages that can carry request values.
    def filter(self, record: logging.LogRecord) -> bool:
        if record.exc_info and record.exc_info[0] is not None:
            record.error = record.exc_info[0].__name__
            record.msg = 'unhandled'
            record.args = None
            record.exc_info = None
            record.exc_text = None
        return True


def install_uvicorn_error_filter() -> None:
    log = logging.getLogger('uvicorn.error')
    if any(isinstance(f, _TypeOnly) for f in log.filters):
        return
    log.addFilter(_TypeOnly())
    log.handlers = list(get_logger().handlers)
    log.propagate = False
