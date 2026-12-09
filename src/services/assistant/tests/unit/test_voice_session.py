import asyncio
from collections.abc import AsyncGenerator
from typing import Any
from uuid import uuid4

from test_run_turn import PERSONA, deps

from assistant.application.run_turn import Session, TurnDeps
from assistant.application.voice_session import CompanionVoices, VoiceDeps, VoiceSession
from assistant.domain.context_budget import Context, Message
from assistant.domain.limits import PCM_BYTES_PER_MINUTE, VOICE_MINUTES_PER_DAY
from assistant.infrastructure.stt_fake import FakeStt
from assistant.infrastructure.tts_fake import FakeTts


class Voice:
    def __init__(self, **kw: Any) -> None:
        self.frames: list[dict[str, Any]] = []
        self.audio: list[bytes] = []
        self.ended = False
        self.stt, self.tts = FakeStt(), FakeTts(kw.pop('tts_delay', 0.0))
        persona = PERSONA.model_copy(
            update={
                'voice': kw.pop('voice', 'female'),
                'name': kw.pop('name', PERSONA.name),
                'nameAlt': kw.pop('nameAlt', ''),
            }
        )
        self.turns: TurnDeps = deps(**kw)
        session = Session('u', uuid4(), persona, Context())
        self.session = VoiceSession(
            self.turns,
            VoiceDeps(self.stt, self.tts, CompanionVoices('male-id', 'female-id')),
            session,
            self._emit,
            self._chunk,
            self._end,
        )

    async def _emit(self, frame: dict[str, Any]) -> None:
        self.frames.append(frame)

    async def _chunk(self, pcm: bytes) -> None:
        self.audio.append(pcm)

    async def _end(self) -> None:
        self.ended = True

    def types(self) -> list[str]:
        return [f['type'] for f in self.frames]

    async def until(self, kind: str) -> None:
        async with asyncio.timeout(3):
            while kind not in self.types():  # noqa: ASYNC110
                await asyncio.sleep(0.01)


async def test_level_two_partial_raises_safety_before_the_final_transcript() -> None:
    v = Voice()
    await v.session.feed(b'I want to end it all')
    await v.until('safety')
    assert 'transcript' in v.types() and v.frames[-1]['level'] == 2
    assert not any(f.get('final') for f in v.frames if f['type'] == 'transcript')
    await v.session.feed(b'<end>')
    await v.until('reply_end')
    assert v.types().count('safety') == 1
    await v.session.close()


async def test_stt_is_hinted_with_both_names() -> None:
    v = Voice()
    assert v.stt.sessions[0].terms == ['Mira']
    await v.session.close()
    named = Voice(name='Rina', nameAlt='রিনা')
    assert named.stt.sessions[0].terms == ['Rina', 'রিনা']
    await named.session.close()


async def test_voice_turn_speaks_each_sentence_and_streams_audio() -> None:
    v = Voice()
    await v.session.feed(b'hello there')
    await v.session.feed(b'<end>')
    await v.until('reply_end')
    await asyncio.sleep(0.05)
    assert v.tts.sessions[0].said == ['I hear you.', 'Tell me more.']
    assert v.audio == [b'I hear you.', b'Tell me more.']
    await v.session.close()


async def test_the_voice_follows_the_persona_setting() -> None:
    for kind, voice in (('male', 'male-id'), ('female', 'female-id')):
        v = Voice(voice=kind)
        await v.session.feed(b'hello there')
        await v.session.feed(b'<end>')
        await v.until('reply_end')
        assert v.tts.sessions[0].voice == voice
        await v.session.close()


class Endless:
    def __init__(self) -> None:
        self.closed = False

    async def stream(self, system: str, messages: list[Message]) -> AsyncGenerator[str]:
        try:
            yield '[warm] First sentence. '
            while True:
                await asyncio.sleep(0.01)
                yield 'more words. '
        finally:
            self.closed = True


async def test_barge_in_stops_tts_and_the_model_stream() -> None:
    model = Endless()
    v = Voice(model=model, tts_delay=0.01)
    await v.session.feed(b'hello')
    await v.session.feed(b'<end>')
    async with asyncio.timeout(3):
        while not v.audio:  # noqa: ASYNC110
            await asyncio.sleep(0.01)
    await v.session.barge_in()
    heard = len(v.audio)
    await asyncio.sleep(0.1)
    assert model.closed and v.tts.sessions[0].cancelled
    assert len(v.audio) == heard and not v.session.busy
    assert v.stt.sessions[0].finalized == 1
    await v.session.close()


async def test_the_sixty_first_voice_minute_is_rate_limited_and_ends() -> None:
    class Counter:
        n = 0

        async def bump(self, user_id: str, kind: str, bucket: str) -> int:
            assert kind == 'voice_day'
            self.n += 1
            return VOICE_MINUTES_PER_DAY if self.n < 2 else VOICE_MINUTES_PER_DAY + 1

    v = Voice(usage=Counter())
    minute = bytes(PCM_BYTES_PER_MINUTE)
    await v.session.feed(minute)
    assert not v.ended
    await v.session.feed(minute)
    assert v.ended and v.frames[-1] == {'type': 'error', 'code': 'assistant.rate_limited'}
    await v.session.close()
