import { createPlayback } from './voice-playback';
import {
  CAPTURE_RATE,
  createBargeDetector,
  createResampler,
  mouthOpen,
  splitChunks,
  rms,
} from './voice-pcm';

export interface VoiceHandlers {
  onPcm(chunk: Int16Array): void;
  onBarge(): void;
  onMouth(open: boolean): void;
}

export interface VoiceIO {
  push(audio: ArrayBuffer): void;
  setStreaming(on: boolean): void;
  close(): void;
}

export const voiceSupported = () =>
  typeof window !== 'undefined' &&
  typeof AudioContext !== 'undefined' &&
  typeof AudioWorkletNode !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia;

export async function openVoiceIO(h: VoiceHandlers): Promise<VoiceIO> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const ctx = new AudioContext();
  try {
    await ctx.audioWorklet.addModule('/companion/capture-worklet.js');
  } catch (cause) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    throw cause;
  }
  const playback = createPlayback(ctx);
  const resample = createResampler(ctx.sampleRate, CAPTURE_RATE);
  const barge = createBargeDetector();
  const node = new AudioWorkletNode(ctx, 'capture-processor');
  const mute = ctx.createGain();
  mute.gain.value = 0;
  const source = ctx.createMediaStreamSource(stream);
  source.connect(node);
  node.connect(mute).connect(ctx.destination);
  let streaming = false;
  let open = false;

  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    if (barge(rms(e.data), playback.playing())) {
      playback.stop();
      h.onBarge();
    }
    if (streaming) for (const part of splitChunks(resample(e.data))) h.onPcm(part);
  };

  let frame = 0;
  const tick = () => {
    const now = playback.playing() && mouthOpen(playback.level());
    if (now !== open) h.onMouth((open = now));
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    push: (audio) => playback.push(audio),
    setStreaming: (on) => (streaming = on),
    close() {
      cancelAnimationFrame(frame);
      node.port.onmessage = null;
      playback.stop();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      if (open) h.onMouth(false);
    },
  };
}
