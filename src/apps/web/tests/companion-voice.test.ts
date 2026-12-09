import { expect, test } from 'vitest';
import {
  createBargeDetector,
  createResampler,
  mouthOpen,
  pcmToFloat,
  rms,
  splitChunks,
} from '../src/features/companion/voice-pcm';

const tone = (n: number, rate: number, hz: number) =>
  Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));

test('48 kHz input is downsampled to a third of the samples, chunk boundaries do not matter', () => {
  const input = tone(4800, 48000, 440);
  const whole = createResampler(48000, 16000)(input);
  expect(whole.length).toBe(1600);
  const split = createResampler(48000, 16000);
  const parts = [input.subarray(0, 1001), input.subarray(1001, 3000), input.subarray(3000)];
  const joined = parts.flatMap((p) => [...split(p)]);
  expect(joined).toEqual([...whole]);
});

test('resampled audio keeps its loudness and clamps to s16', () => {
  const out = createResampler(44100, 16000)(tone(4410, 44100, 300));
  expect(rms(out) / 0x8000).toBeGreaterThan(0.33);
  expect(rms(out) / 0x8000).toBeLessThan(0.38);
  const loud = createResampler(16000, 16000)(Float32Array.of(2, -2, 0.5));
  expect([...loud]).toEqual([0x7fff, -0x8000]);
});

test('capture is split into chunks no bigger than 32 KB', () => {
  const parts = splitChunks(new Int16Array(40000));
  expect(parts.map((p) => p.byteLength)).toEqual([32768, 32768, 14464]);
});

test('server audio decodes as little-endian s16', () => {
  const bytes = Uint8Array.of(0x00, 0x40, 0x00, 0xc0);
  expect([...pcmToFloat(bytes)]).toEqual([0.5, -0.5]);
});

test('mouth opens above the loudness threshold only', () => {
  expect(mouthOpen(0.01)).toBe(false);
  expect(mouthOpen(0.2)).toBe(true);
});

test('barge-in needs several loud frames while audio plays', () => {
  const barge = createBargeDetector(0.06, 3);
  expect([0.1, 0.1, 0.1].map((l) => barge(l, false))).toEqual([false, false, false]);
  expect([0.1, 0.01, 0.1, 0.1].map((l) => barge(l, true))).toEqual([false, false, false, false]);
  expect([0.01, 0.1, 0.1, 0.1].map((l) => barge(l, true))).toEqual([false, false, false, true]);
});
