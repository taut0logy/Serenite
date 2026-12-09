import argparse
import asyncio
import os
import wave
from pathlib import Path

import httpx

from assistant.config import load_env
from assistant.infrastructure.stt_soniox import SonioxStt
from assistant.infrastructure.tts_soniox import SAMPLE_RATE, SonioxTts
from assistant.main import soniox_voices

CHUNK = 3200


def cer(ref: str, hyp: str) -> float:
    ref, hyp = ''.join(ref.split()), ''.join(hyp.split())
    row = list(range(len(hyp) + 1))
    for i, a in enumerate(ref, 1):
        prev, row[0] = row[0], i
        for j, b in enumerate(hyp, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (a != b))
    return row[-1] / max(len(ref), 1)


def read_lines(path: Path) -> list[tuple[str, str]]:
    pairs = [line.split('|', 1) for line in path.read_text(encoding='utf-8').splitlines() if line]
    return [(lang.strip(), text.strip()) for lang, text in pairs]


async def synthesize(tts: SonioxTts, voice: str, lang: str, text: str) -> tuple[bytes, float]:
    session = tts.session(voice, lang)
    loop = asyncio.get_running_loop()
    started, first, pcm = loop.time(), 0.0, bytearray()
    await session.say(text, True)
    async for chunk in session.audio():
        first = first or loop.time() - started
        pcm += chunk
    return bytes(pcm), first


async def transcribe(stt: SonioxStt, lang: str, pcm: bytes) -> str:
    session = stt.session([lang])
    for i in range(0, len(pcm), CHUNK):
        await session.send(pcm[i : i + CHUNK])
    await session.end_audio()
    finals = [t.text async for t in session.events() if t.final]
    await session.close()
    return ' '.join(finals)


def write_wav(path: Path, pcm: bytes, rate: int) -> None:
    with wave.open(str(path), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(pcm)


def read_wav(path: Path) -> bytes:
    with wave.open(str(path), 'rb') as clip:
        if (clip.getnchannels(), clip.getsampwidth(), clip.getframerate()) != (1, 2, 16000):
            raise SystemExit(f'{path.name} must be 16 kHz mono 16-bit PCM')
        return clip.readframes(clip.getnframes())


async def list_voices(key: str, model: str) -> None:
    async with httpx.AsyncClient(headers={'Authorization': f'Bearer {key}'}) as http:
        body = (await http.get('https://api.soniox.com/v1/tts-models')).json()
    for m in body['models']:
        if m['id'] == model:
            for v in m['voices']:
                print(v['id'], v.get('gender', ''), v.get('description', ''), sep='\t')


async def run(args: argparse.Namespace) -> None:
    load_env()
    key, env = os.environ['SONIOX_API_KEY'], os.environ
    tts_model = env.get('ASSISTANT_TTS_MODEL', 'tts-rt-v2')
    if args.voices:
        return await list_voices(key, tts_model)
    stt = SonioxStt(key, env.get('ASSISTANT_STT_MODEL', 'stt-rt-v5'))
    voice = args.voice or soniox_voices(env).of('faisal' if args.voice_kind == 'male' else 'layla')
    lines = read_lines(args.say)
    if args.hear:
        print('clip\tlang\tcer')
        for clip, (lang, text) in zip(sorted(args.hear.glob('*.wav')), lines, strict=False):
            heard = await transcribe(stt, lang, read_wav(clip))
            print(f'{clip.name}\t{lang}\t{cer(text, heard):.3f}')
        return
    args.out.mkdir(parents=True, exist_ok=True)
    tts = SonioxTts(key, tts_model)
    for n, (lang, text) in enumerate(lines, 1):
        pcm, first = await synthesize(tts, voice, lang, text)
        write_wav(args.out / f'{n:02d}-{lang}.wav', pcm, SAMPLE_RATE)
        seconds = len(pcm) / 2 / SAMPLE_RATE
        print(f'{n:02d}-{lang}.wav	first_audio_s={first:.2f}	audio_s={seconds:.1f}')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--say', type=Path, help='file of lang|sentence lines')
    parser.add_argument('--hear', type=Path, help='folder of 16 kHz mono clips, one per line')
    parser.add_argument('--out', type=Path, default=Path('.voice-check'))
    parser.add_argument('--voice', help='explicit voice id, overrides --voice-kind')
    parser.add_argument(
        '--voice-kind', '--voice-gender', default='female', choices=['male', 'female']
    )
    parser.add_argument('--voices', action='store_true', help='list voices of the TTS model')
    asyncio.run(run(parser.parse_args()))


if __name__ == '__main__':
    main()
