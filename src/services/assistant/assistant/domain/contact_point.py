import re

PHONE = re.compile(r'^\+\d{8,15}$')
EMAIL = re.compile(r'^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$')


def normalise_phone(raw: str) -> str:
    cleaned = re.sub(r'[\s\-().]', '', raw)
    if not PHONE.match(cleaned):
        raise ValueError('phone must be international, like +8801712345678')
    return cleaned


def normalise_email(raw: str) -> str:
    cleaned = raw.strip().lower()
    if len(cleaned) > 254 or not EMAIL.match(cleaned):
        raise ValueError('invalid email')
    return cleaned
