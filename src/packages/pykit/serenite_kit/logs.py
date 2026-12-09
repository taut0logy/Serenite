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
