import re
import unicodedata

NAME_MAX = 24
RESERVED = frozenset(
    'doctor dr therapist counsellor counselor psychiatrist psychologist nurse admin moderator '
    'emergency police ambulance 999 ডাক্তার থেরাপিস্ট পুলিশ জরুরি'.split()
)


class NameInvalid(ValueError):
    pass


class NameReserved(ValueError):
    pass


def clean_name(raw: str, *, optional: bool = False) -> str:
    name = ' '.join(unicodedata.normalize('NFC', raw).split())
    for word in re.split(r'[\s-]+', name.casefold()):
        if word.strip('.,:;!?') in RESERVED:
            raise NameReserved(name)
    if not name:
        if optional:
            return name
        raise NameInvalid(name)
    if len(name) > NAME_MAX or not all(
        c in ' -' or unicodedata.category(c)[0] in 'LM' for c in name
    ):
        raise NameInvalid(name)
    return name
