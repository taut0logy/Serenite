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
        'relative aspect-video min-w-0 overflow-hidden rounded-lg bg-muted',
        speaking && 'ring-2 ring-ring',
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
          className="grid size-full place-items-center text-2xl font-semibold text-muted-foreground"
          aria-hidden
        >
          {[...name][0]?.toUpperCase()}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-center gap-1.5 bg-background/70 px-2 py-1 text-sm">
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
