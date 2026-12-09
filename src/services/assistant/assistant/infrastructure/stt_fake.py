import asyncio
from collections.abc import AsyncIterator

from assistant.application.ports import Transcript

END = b'<end>'


class FakeSttSession:
    def __init__(self) -> None:
        self._queue: asyncio.Queue[Transcript | None] = asyncio.Queue()
        self._text = ''
        self.finalized = 0
        self.terms: list[str] = []

    async def send(self, pcm: bytes) -> None:
        if pcm == END:
            return await self._end()
        self._text = pcm.decode('utf-8', 'ignore')
        await self._queue.put(Transcript(self._text))

    async def _end(self) -> None:
        text, self._text = self._text, ''
        if text:
            await self._queue.put(Transcript(text, True, True))

    async def finalize(self) -> None:
        self.finalized += 1
        await self._end()

    async def events(self) -> AsyncIterator[Transcript]:
        while (item := await self._queue.get()) is not None:
            yield item

    async def close(self) -> None:
        await self._queue.put(None)


class FakeStt:
    def __init__(self) -> None:
        self.sessions: list[FakeSttSession] = []

    def session(self, langs: list[str], terms: list[str]) -> FakeSttSession:
        self.sessions.append(FakeSttSession())
        self.sessions[-1].terms = terms
        return self.sessions[-1]
