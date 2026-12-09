import { PLAYBACK_RATE, pcmToFloat, rms } from './voice-pcm';

export function createPlayback(ctx: AudioContext) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.connect(ctx.destination);
  const samples = new Float32Array(analyser.fftSize);
  const live = new Set<AudioBufferSourceNode>();
  let next = 0;
  let spare: Uint8Array = new Uint8Array(0);

  return {
    push(data: ArrayBuffer) {
      const joined = new Uint8Array(spare.length + data.byteLength);
      joined.set(spare);
      joined.set(new Uint8Array(data), spare.length);
      const even = joined.length - (joined.length % 2);
      spare = joined.slice(even);
      if (even === 0) return;
      const pcm = pcmToFloat(joined.subarray(0, even));
      const buffer = ctx.createBuffer(1, pcm.length, PLAYBACK_RATE);
      buffer.copyToChannel(pcm, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(analyser);
      source.onended = () => live.delete(source);
      const at = Math.max(next, ctx.currentTime + 0.03);
      source.start(at);
      next = at + buffer.duration;
      live.add(source);
    },
    stop() {
      for (const s of live) {
        s.onended = null;
        s.stop();
      }
      live.clear();
      spare = new Uint8Array(0);
      next = 0;
    },
    playing: () => live.size > 0,
    level() {
      analyser.getFloatTimeDomainData(samples);
      return rms(samples);
    },
  };
}
