'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

export function MicMeter({ track }: { track: MediaStreamTrack | null }) {
  const t = useTranslations('meeting.lobby');
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!track) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    context.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let frame = 0;
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0);
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, peak / 64)})`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, [track]);

  return (
    <div className="grid gap-1">
      <span className="text-sm">{t('micLevel')}</span>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          ref={bar}
          className="h-full origin-left scale-x-0 bg-primary transition-transform duration-75"
        />
      </div>
    </div>
  );
}
