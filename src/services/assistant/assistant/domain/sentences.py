ENDS = '।?!'
MAX_CHARS = 300


def _cut(buffer: str) -> int:
    for i, ch in enumerate(buffer):
        if ch in ENDS:
            end = i + 1
            while end < len(buffer) and buffer[end] in ENDS:
                end += 1
            return end
        if ch == '.' and i + 1 < len(buffer) and buffer[i + 1].isspace():
            return i + 1
    if len(buffer) > MAX_CHARS:
        space = buffer.rfind(' ', 0, MAX_CHARS)
        return space + 1 if space > 0 else MAX_CHARS
    return 0


class SentenceSplitter:
    def __init__(self) -> None:
        self._buffer = ''

    def feed(self, text: str) -> list[str]:
        self._buffer += text
        out: list[str] = []
        while cut := _cut(self._buffer):
            sentence, self._buffer = self._buffer[:cut].strip(), self._buffer[cut:]
            if sentence:
                out.append(sentence)
        return out

    def flush(self) -> str:
        rest, self._buffer = self._buffer.strip(), ''
        return rest
