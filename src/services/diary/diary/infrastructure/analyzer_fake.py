import re
from collections import Counter
from datetime import date, timedelta

from diary.application.ports import Locale
from diary.domain.periods import Kind
from diary.domain.record import Plan, Record

MOODS = {'sad': 'low', 'happy': 'good'}
THEMES = {
    'sleep': ('sleep', 'insomnia'),
    'work': ('work', 'job'),
    'family': ('family', 'mother', 'father'),
}


class FakeAnalyzer:
    async def entry(self, text: str, today: date, locale: Locale) -> Record:
        lower = text.lower()
        sentence = (re.split(r'[.!?।]', text.strip())[0].strip() or text.strip() or 'entry')[:60]
        mood = next((m for word, m in MOODS.items() if word in lower), None)
        themes = [t for t, words in THEMES.items() if any(w in lower for w in words)]
        plans = [Plan(text=sentence, on=today + timedelta(days=1))] if 'tomorrow' in lower else []
        return Record(summary=sentence, mood=mood, themes=themes, plans=plans)  # type: ignore[arg-type]

    async def rollup(self, kind: Kind, records: list[Record], locale: Locale) -> Record:
        moods = Counter(r.mood for r in records if r.mood)
        themes = Counter(t for r in records for t in r.themes)
        return Record(
            summary=' '.join(r.summary for r in records)[:280],
            mood=moods.most_common(1)[0][0] if moods else None,
            themes=[t for t, _ in themes.most_common(5)],
        )
