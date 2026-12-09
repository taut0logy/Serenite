import json
import os
import threading
import time
import uuid
from datetime import UTC, datetime
from typing import Any

_lock = threading.Lock()
_last_ms = 0
_seq = 0


def new_event_id() -> str:
    global _last_ms, _seq
    with _lock:
        ms = time.time_ns() // 1_000_000
        if ms <= _last_ms:
            _seq += 1
            if _seq > 0xFFF:
                _last_ms += 1
                _seq = 0
            ms = _last_ms
        else:
            _last_ms, _seq = ms, 0
        t, seq = ms, _seq
    rand = int.from_bytes(os.urandom(8)) & 0x3FFFFFFFFFFFFFFF
    value = (t << 80) | (7 << 76) | (seq << 64) | (0b10 << 62) | rand
    return str(uuid.UUID(int=value))


def build_envelope(
    event_type: str, source: str, subject: str, aggregate_version: int, data: dict[str, Any]
) -> dict[str, Any]:
    return {
        'specversion': '1.0',
        'id': new_event_id(),
        'type': event_type,
        'source': source,
        'subject': subject,
        'time': datetime.now(UTC).isoformat(timespec='milliseconds').replace('+00:00', 'Z'),
        'aggregateVersion': aggregate_version,
        'data': data,
    }


def parse_envelope(raw: bytes, expected_type: str, delivered_subject: str) -> dict[str, Any]:
    try:
        env = json.loads(raw)
        if (
            not isinstance(env, dict)
            or env.get('specversion') != '1.0'
            or not isinstance(env.get('data'), dict)
            or not isinstance(env.get('subject'), str)
            or not env['subject']
            or not isinstance(env.get('aggregateVersion'), int)
        ):
            raise ValueError('malformed envelope')
        uuid.UUID(str(env.get('id')))
        datetime.fromisoformat(str(env.get('time')))
    except ValueError as err:
        raise ValueError(f'invalid envelope: {err}') from err
    if env.get('type') != expected_type or delivered_subject != expected_type:
        raise ValueError('type does not match subject')
    if env.get('source') != expected_type.split('.')[0]:
        raise ValueError('source does not match type')
    return env
