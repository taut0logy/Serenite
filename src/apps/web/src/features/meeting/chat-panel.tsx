'use client';

import { useEffect, useRef } from 'react';
import type { ChatMessage } from '@serenite/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ChatComposer } from './chat-composer';
import { EmptyNote } from '@/components/empty-note';

export function ChatPanel({
  open,
  onOpenChange,
  messages,
  selfId,
  enabled,
  facilitator,
  onSend,
  onToggle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  messages: ChatMessage[];
  selfId: string | null;
  enabled: boolean;
  facilitator: boolean;
  onSend: (text: string) => Promise<unknown>;
  onToggle: (enabled: boolean) => Promise<unknown>;
}) {
  const t = useTranslations('meeting.inroom.chat');
  const locale = useLocale();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) end.current?.scrollIntoView?.({ block: 'end' });
  }, [open, messages.length]);
  const time = (at: string) =>
    new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={t('close')} className="w-full max-w-full sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
          <SheetDescription>{t('notSaved')}</SheetDescription>
          {facilitator && (
            <Button
              variant="outline"
              onClick={() => void onToggle(!enabled).catch(() => undefined)}
            >
              {enabled ? t('turnOff') : t('turnOn')}
            </Button>
          )}
        </SheetHeader>
        <div role="log" className="min-h-0 flex-1 overflow-y-auto px-4">
          {messages.length === 0 && <EmptyNote>{t('empty')}</EmptyNote>}
          <ol className="grid gap-3">
            {messages.map((m) => (
              <li key={m.id} className="min-w-0">
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {m.peerId === selfId ? t('you') : m.name}
                  </span>{' '}
                  <time dateTime={m.at}>{time(m.at)}</time>
                </p>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p>
              </li>
            ))}
          </ol>
          <div ref={end} />
        </div>
        <ChatComposer enabled={enabled} onSend={onSend} />
      </SheetContent>
    </Sheet>
  );
}
