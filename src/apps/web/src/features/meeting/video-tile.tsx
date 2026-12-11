'use client';

import { HandIcon, MicOffIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export function VideoTile({
  name,
  stream,
  mirrored = false,
  micOff = false,
  hand = false,
  speaking = false,
  reconnecting = false,
  className,
}: {
  name: string;
  stream: MediaStream | null;
  mirrored?: boolean;
  micOff?: boolean;
  hand?: boolean;
  speaking?: boolean;
  reconnecting?: boolean;
  className?: string;
}) {
  const t = useTranslations('meeting.room');
  return (
    <div
      className={cn(
        'relative aspect-video min-w-0 overflow-hidden rounded-lg border-2 border-foreground bg-muted',
        speaking && 'ring-4 ring-pink',
        className,
      )}
      data-speaking={speaking || undefined}
    >
      {stream ? (
        <video
          ref={(el) => {
            if (el && el.srcObject !== stream) el.srcObject = stream;
          }}
          autoPlay
          playsInline
          muted
          className={cn('size-full object-cover', mirrored && '-scale-x-100')}
        />
      ) : (
        <div
          className="halftone grid size-full place-items-center font-display text-4xl font-black text-muted-foreground"
          aria-hidden
        >
          {[...name][0]?.toUpperCase()}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-center gap-1.5 bg-background/85 px-2 py-1 text-sm font-semibold">
        {hand && <HandIcon className="size-4 shrink-0" aria-label={t('handRaised')} />}
        {micOff && <MicOffIcon className="size-4 shrink-0" aria-label={t('micOff')} />}
        <span className="truncate">{name}</span>
        {reconnecting && (
          <span className="shrink-0 text-muted-foreground">{t('reconnecting')}</span>
        )}
      </div>
    </div>
  );
}
