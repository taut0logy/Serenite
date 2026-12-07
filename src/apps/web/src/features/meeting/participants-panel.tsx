'use client';

import type { PeerView } from '@serenite/contracts';
import { HandIcon, MicOffIcon, VideoOffIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { ModerationMenu, type Moderation } from './moderation-menu';

export function ParticipantsPanel({
  open,
  onOpenChange,
  peers,
  selfId,
  handOrder,
  facilitator,
  actions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peers: PeerView[];
  selfId: string | null;
  handOrder: string[];
  facilitator: boolean;
  actions: Moderation;
}) {
  const t = useTranslations('meeting.inroom.people');
  const rank = (p: PeerView) => {
    const at = handOrder.indexOf(p.id);
    return at < 0 ? Infinity : at;
  };
  const sorted = [...peers].sort((a, b) => rank(a) - rank(b));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={t('close')} className="w-full max-w-full sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
          <SheetDescription>{t('count', { count: peers.length })}</SheetDescription>
        </SheetHeader>
        <ul className="grid gap-1 px-4 pb-4">
          {sorted.map((p) => (
            <li key={p.id} className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {p.name}
                {p.id === selfId && <span className="text-muted-foreground"> {t('you')}</span>}
                {p.role === 'facilitator' && (
                  <span className="text-muted-foreground"> {t('facilitator')}</span>
                )}
                {!p.connected && <span className="text-muted-foreground"> {t('away')}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                {p.hand && <HandIcon className="size-4" aria-label={t('handRaised')} />}
                {!p.mic && <MicOffIcon className="size-4" aria-label={t('micOff')} />}
                {!p.cam && <VideoOffIcon className="size-4" aria-label={t('camOff')} />}
                {facilitator && p.id !== selfId && <ModerationMenu peer={p} actions={actions} />}
              </span>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
