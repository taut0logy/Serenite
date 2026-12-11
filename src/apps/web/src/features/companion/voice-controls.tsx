'use client';

import { Mic, Square } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { useConversation } from './use-conversation';

type Voice = ReturnType<typeof useConversation>['voice'];

export function VoiceControls({ voice, busy }: { voice: Voice; busy: boolean }) {
  const t = useTranslations('companion.voice');
  const { state, caption, notice } = voice;
  return (
    <div className="grid gap-2">
      {notice && (
        <p role="status" className="text-muted-foreground">
          {t(notice)}
        </p>
      )}
      {state === 'off' && voice.available && (
        <Button
          variant="outline"
          size="lg"
          className="justify-self-start"
          disabled={busy}
          onClick={() => void voice.start()}
        >
          <Mic aria-hidden />
          {t('start')}
        </Button>
      )}
      {state === 'starting' && (
        <p role="status" className="font-hand text-lg text-link">
          {t('starting')}
        </p>
      )}
      {state === 'on' && (
        <>
          <p role="status" className="flex items-center gap-2 font-semibold">
            <span aria-hidden className="size-2.5 rounded-full bg-pink motion-safe:animate-pulse" />
            {t('listening')}
          </p>
          {caption && (
            <p className="rounded-md border-2 border-dashed border-foreground/40 p-2 break-words text-muted-foreground">
              <span className="sr-only">{t('caption')}: </span>
              {caption}
            </p>
          )}
          <Button size="lg" className="justify-self-start" onClick={voice.stop}>
            <Square aria-hidden />
            {t('stop')}
          </Button>
        </>
      )}
    </div>
  );
}
