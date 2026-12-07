'use client';

import { useCallback, useRef, useState } from 'react';
import { Volume2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

export function AudioSink({ tracks }: { tracks: MediaStreamTrack[] }) {
  const t = useTranslations('meeting.room');
  const elements = useRef(new Set<HTMLAudioElement>());
  const [blocked, setBlocked] = useState(false);

  const playAll = useCallback(() => {
    for (const el of elements.current)
      el.play().then(
        () => setBlocked(false),
        () => setBlocked(true),
      );
  }, []);

  return (
    <>
      {tracks.map((track) => (
        <audio
          key={track.id}
          autoPlay
          ref={(el) => {
            if (!el) return;
            el.srcObject = new MediaStream([track]);
            elements.current.add(el);
            el.play().catch(() => setBlocked(true));
            return () => {
              elements.current.delete(el);
            };
          }}
        />
      ))}
      {blocked && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-overlay p-4">
          <Button size="lg" onClick={playAll}>
            <Volume2Icon aria-hidden />
            {t('tapForSound')}
          </Button>
        </div>
      )}
    </>
  );
}
