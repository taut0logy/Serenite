import base64

import pytest
from cryptography.exceptions import InvalidTag

from assistant.domain.contact_point import normalise_email, normalise_phone
from assistant.infrastructure.contact_crypto import ContactVault

K1 = base64.b64encode(b'1' * 32).decode()
K2 = base64.b64encode(b'2' * 32).decode()
IDX = base64.b64encode(b'i' * 32).decode()


def test_round_trip_keeps_key_id_and_binds_the_row() -> None:
    vault = ContactVault({'k1': K1}, 'k1', IDX)
    key_id, sealed = vault.seal('u:1', {'phone': '+8801712345678'})
    assert key_id == 'k1' and b'8801712345678' not in sealed
    assert vault.open(key_id, 'u:1', sealed) == {'phone': '+8801712345678'}
    with pytest.raises(InvalidTag):
        vault.open(key_id, 'u:2', sealed)


def test_rotation_reads_old_rows_and_blind_index_is_stable() -> None:
    old = ContactVault({'k1': K1}, 'k1', IDX)
    _, sealed = old.seal('u:1', {'a': 1})
    new = ContactVault({'k1': K1, 'k2': K2}, 'k2', IDX)
    assert new.open('k1', 'u:1', sealed) == {'a': 1}
    assert new.seal('u:1', {})[0] == 'k2'
    assert old.blind('phone', '+1') == new.blind('phone', '+1') != old.blind('email', '+1')


def test_points_are_normalised() -> None:
    assert normalise_phone('+880 (171) 234-5678') == '+8801712345678'
    assert normalise_email(' Mum@Example.COM ') == 'mum@example.com'
    for bad in ('01712345678', '+12', 'abc'):
        with pytest.raises(ValueError):
            normalise_phone(bad)
