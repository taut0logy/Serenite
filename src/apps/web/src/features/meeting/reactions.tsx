'use client';

import { useEffect, useState } from 'react';
import type { ReactionEmoji } from '@serenite/contracts';
import { SmilePlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Reaction } from './meeting-reducer';

const GLYPHS = {
  heart: '\u2764\uFE0F',
  clap: '\u{1F44F}',
  thumbsup: '\u{1F44D}',
  smile: '\u{1F642}',
  wave: '\u{1F44B}',
} satisfies Record<ReactionEmoji, string>;
const EMOJIS = Object.keys(GLYPHS) as ReactionEmoji[];
const SHOWN_MS = 3000;

export function ReactionMenu({ onReact }: { onReact: (emoji: ReactionEmoji) => void }) {
  const t = useTranslations('meeting.inroom.reactions');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label={t('open')}>
          <SmilePlusIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="flex gap-1">
        {EMOJIS.map((emoji) => (
          <DropdownMenuItem
            key={emoji}
            aria-label={t(emoji)}
            className="min-w-touch justify-center text-xl"
            onSelect={() => onReact(emoji)}
          >
            {GLYPHS[emoji]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ReactionFloat({
  reactions,
  nameOf,
}: {
  reactions: Reaction[];
  nameOf: (peerId: string) => string;
}) {
  const t = useTranslations('meeting.inroom.reactions');
  const [shown, setShown] = useState<Reaction[]>([]);
  const last = reactions.at(-1);
  useEffect(() => {
    if (!last) return;
    setShown((all) => [...all, last].slice(-5));
    const timer = window.setTimeout(
      () => setShown((all) => all.filter((r) => r.seq !== last.seq)),
      SHOWN_MS,
    );
    return () => window.clearTimeout(timer);
  }, [last]);

  return (
    <>
      <p role="status" className="sr-only">
        {last ? t('from', { name: nameOf(last.peerId), emoji: t(last.emoji) }) : ''}
      </p>
      <ul
        aria-hidden
        className="pointer-events-none fixed start-3 bottom-24 z-20 grid max-w-[calc(100vw-1.5rem)] gap-1"
      >
        {shown.map((r) => (
          <li
            key={r.seq}
            className="flex min-w-0 items-center gap-2 rounded-sm border-2 border-foreground bg-background/90 px-3 py-1 text-sm"
          >
            <span className="text-xl">{GLYPHS[r.emoji]}</span>
            <span className="truncate">{nameOf(r.peerId)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
