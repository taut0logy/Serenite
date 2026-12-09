import pytest

from assistant.domain.names import NameInvalid, NameReserved, clean_name


def test_names_are_normalised_and_bounded() -> None:
    assert clean_name('  Mira   Jo-an ') == 'Mira Jo-an'
    assert clean_name('é') == 'é'
    assert clean_name('সেরেনিটি') == 'সেরেনিটি'
    assert clean_name('', optional=True) == ''
    assert clean_name('x' * 24) == 'x' * 24
    for bad in ('', '   ', 'x' * 25, 'Mira1', 'a_b', 'Mira!', '<b>', '১২'):
        with pytest.raises(NameInvalid):
            clean_name(bad)


def test_reserved_words_are_rejected_in_both_scripts() -> None:
    for bad in (
        'Doctor',
        'dr',
        'Dr.',
        'Nurse Mira',
        'police-bot',
        'EMERGENCY',
        '999',
        'ডাক্তার',
        'জরুরি সঙ্গী',
        'পুলিশ',
    ):
        with pytest.raises(NameReserved):
            clean_name(bad)
    assert clean_name('Doctora') == 'Doctora'
