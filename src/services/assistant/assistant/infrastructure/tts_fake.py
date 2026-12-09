import asyncio
from collections.abc import AsyncIterator


class FakeTtsSession:
    def __init__(self, voice: str, lang: str, delay_s: float) -> None:
        self.voice, self.lang, self.delay_s = voice, lang, delay_s
        self.said: list[str] = []
        self.cancelled = False
        self._queue: asyncio.Queue[bytes | None] = asyncio.Queue()

    async def say(self, fragment: str, last: bool) -> None:
        if fragment:
            self.said.append(fragment)
            await self._queue.put(fragment.encode())
        if last:
            await self._queue.put(None)

    async def audio(self) -> AsyncIterator[bytes]:
        while (chunk := await self._queue.get()) is not None:
            await asyncio.sleep(self.delay_s)
            yield chunk

    async def cancel(self) -> None:
        self.cancelled = True
        await self._queue.put(None)


class FakeTts:
    def __init__(self, delay_s: float = 0.0) -> None:
        self.delay_s = delay_s
        self.sessions: list[FakeTtsSession] = []

    def session(self, voice: str, lang: str) -> FakeTtsSession:
        self.sessions.append(FakeTtsSession(voice, lang, self.delay_s))
        return self.sessions[-1]
