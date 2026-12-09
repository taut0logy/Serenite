export const CAPTURE_RATE = 16000;
export const PLAYBACK_RATE = 24000;
export const MAX_CHUNK_BYTES = 32 * 1024;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createResampler(inRate: number, outRate: number) {
  const step = inRate / outRate;
  let pos = -1;
  let prev = 0;
  return (input: Float32Array): Int16Array => {
    const n = input.length;
    if (pos < 0 && n > 0) {
      pos = 1;
      prev = input[0] ?? 0;
    }
    const at = (i: number) => (i === 0 ? prev : (input[i - 1] ?? 0));
    const out = new Int16Array(Math.ceil(Math.max(0, n - pos) / step) + 1);
    let count = 0;
    for (; pos >= 0 && pos < n; pos += step, count++) {
      const i = Math.floor(pos);
      const s = at(i) + (at(i + 1) - at(i)) * (pos - i);
      const c = clamp(s, -1, 1);
      out[count] = c < 0 ? c * 0x8000 : c * 0x7fff;
    }
    pos -= n;
    if (n > 0) prev = input[n - 1] ?? 0;
    return out.subarray(0, count);
  };
}

export function splitChunks(pcm: Int16Array, maxBytes = MAX_CHUNK_BYTES): Int16Array[] {
  const per = Math.floor(maxBytes / 2);
  const parts: Int16Array[] = [];
  for (let i = 0; i < pcm.length; i += per) parts.push(pcm.subarray(i, i + per));
  return parts;
}

export function pcmToFloat(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(bytes.byteLength >> 1);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

export function rms(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += (samples[i] ?? 0) ** 2;
  return Math.sqrt(sum / samples.length);
}

export const mouthOpen = (level: number, threshold = 0.03) => level > threshold;

export function createBargeDetector(threshold = 0.06, frames = 4) {
  let loud = 0;
  return (level: number, playing: boolean): boolean => {
    loud = playing && level > threshold ? loud + 1 : 0;
    if (loud < frames) return false;
    loud = 0;
    return true;
  };
}
