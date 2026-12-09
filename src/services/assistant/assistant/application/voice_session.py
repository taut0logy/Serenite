import asyncio
import contextlib
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from assistant.application.ports import AssistantError, SpeechToText, TextToSpeech, TtsSession
from assistant.application.run_turn import (
    BENGALI,
    Emit,
    Session,
    TurnDeps,
    run_turn,
    screen_partial,
)
from assistant.application.usage_limits import VoiceMeter
from assistant.domain.limits import TURN_TEXT_MAX
from assistant.domain.sentences import SentenceSplitter
from serenite_kit.logs import get_logger

EmitAudio = Callable[[bytes], Awaitable[None]]


@dataclass(frozen=True)
class CompanionVoices:
    male: str
    female: str

    def of(self, voice: str) -> str:
        return self.male if voice == 'male' else self.female


@dataclass(frozen=True)
class VoiceDeps:
    stt: SpeechToText
    tts: TextToSpeech
    voices: CompanionVoices


class Speaker:
    def __init__(self, deps: VoiceDeps, session: Session, emit: Emit, audio: EmitAudio) -> None:
        self._deps, self._session, self._emit, self._audio = deps, session, emit, audio
        self._split = SentenceSplitter()
        self._tts: TtsSession | None = None
        self._pump: asyncio.Task[None] | None = None
        self._done = False

    async def frame(self, frame: dict[str, Any]) -> None:
        await self._emit(frame)
        if frame['type'] == 'reply_delta':
            for sentence in self._split.feed(frame['text']):
                await self._say(sentence, False)
        elif frame['type'] == 'reply_end':
            await self.finish()

    def _lang(self, text: str) -> str:
        language = self._session.persona.language
        if language != 'mixed':
            return language
        return 'bn' if BENGALI.search(text) else 'en'

    async def _say(self, text: str, last: bool) -> None:
        if self._tts is None:
            self._tts = self._deps.tts.session(
                self._deps.voices.of(self._session.persona.voice), self._lang(text)
            )
            self._pump = asyncio.create_task(self._play(self._tts))
        await self._tts.say(text, last)

    async def finish(self) -> None:
        rest = self._split.flush()
        if not self._done and (rest or self._tts is not None):
            self._done = True
            await self._say(rest, True)

    async def _play(self, tts: TtsSession) -> None:
        try:
            async for chunk in tts.audio():
                await self._audio(chunk)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            get_logger().warning('tts failed', extra={'error': type(exc).__name__})
            with contextlib.suppress(Exception):
                await self._emit({'type': 'error', 'code': 'assistant.voice_unavailable'})

    async def cancel(self) -> None:
        tts, pump, self._tts, self._pump = self._tts, self._pump, None, None
        if pump is not None:
            pump.cancel()
            await asyncio.gather(pump, return_exceptions=True)
        if tts is not None:
            with contextlib.suppress(Exception):
                await tts.cancel()

    async def drain(self) -> None:
        if self._pump is not None:
            await asyncio.gather(self._pump, return_exceptions=True)


class VoiceSession:
    def __init__(
        self,
        turns: TurnDeps,
        voice: VoiceDeps,
        session: Session,
        emit: Emit,
        audio: EmitAudio,
        end: Callable[[], Awaitable[None]],
    ) -> None:
        self._turns, self._voice, self._session = turns, voice, session
        self._emit, self._audio, self._end = emit, audio, end
        self._stt = voice.stt.session(self._langs(), self._terms())
        self._meter = VoiceMeter(turns.usage, session.user_id)
        self._speaker: Speaker | None = None
        self._turn: asyncio.Task[None] | None = None
        self._count = 0
        self._listener = asyncio.create_task(self._listen())

    def _langs(self) -> list[str]:
        language = self._session.persona.language
        return ['bn', 'en'] if language == 'mixed' else [language]

    def _terms(self) -> list[str]:
        p = self._session.persona
        return [n for n in (p.name, p.nameAlt) if n]

    @property
    def busy(self) -> bool:
        return self._turn is not None and not self._turn.done()

    async def feed(self, pcm: bytes) -> None:
        try:
            await self._meter.spend(pcm, self._turns.clock())
        except AssistantError as exc:
            await self._emit({'type': 'error', 'code': exc.code})
            await self._end()
            return
        await self._stt.send(pcm)

    async def barge_in(self) -> None:
        await self._stop_turn()
        await self._stt.finalize()

    async def _stop_turn(self) -> None:
        if self._turn is not None:
            self._turn.cancel()
            await asyncio.gather(self._turn, return_exceptions=True)
        if self._speaker is not None:
            await self._speaker.cancel()

    async def _listen(self) -> None:
        try:
            async for item in self._stt.events():
                await self._emit({'type': 'transcript', 'text': item.text, 'final': item.final})
                if not item.final:
                    await screen_partial(
                        self._turns, self._session, item.text[:TURN_TEXT_MAX], self._emit
                    )
                else:
                    await self._stop_turn()
                    self._count += 1
                    self._turn = asyncio.create_task(self._reply(f'v{self._count}', item.text))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            get_logger().warning('stt failed', extra={'error': type(exc).__name__})
            with contextlib.suppress(Exception):
                await self._emit({'type': 'error', 'code': 'assistant.voice_unavailable'})

    async def _reply(self, turn_id: str, text: str) -> None:
        speaker = self._speaker = Speaker(self._voice, self._session, self._emit, self._audio)
        try:
            await run_turn(self._turns, self._session, turn_id, text, speaker.frame)
            await speaker.drain()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            get_logger().error('voice turn failed', extra={'error': type(exc).__name__})
            with contextlib.suppress(Exception):
                await self._emit({'type': 'error', 'code': 'internal'})

    async def close(self) -> None:
        self._listener.cancel()
        await asyncio.gather(self._listener, return_exceptions=True)
        await self._stop_turn()
        with contextlib.suppress(Exception):
            await self._stt.close()
