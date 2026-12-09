from assistant.application.grade_turn import Judgement

LEVEL_MARKERS = {'[fake:level=2]': 2, '[fake:level=1]': 1}
REFUSE_MARKER = '[fake:refuse]'


class FakeClassifier:
    async def judge(self, text: str, lang: str) -> Judgement:
        level = max((v for k, v in LEVEL_MARKERS.items() if k in text), default=0)
        return Judgement(level, REFUSE_MARKER in text)
