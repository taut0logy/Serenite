'use client';

import { useState } from 'react';
import type { PeerView } from '@serenite/contracts';
import { EllipsisVerticalIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ActionDialog } from '@/features/groups/action-dialog';
import { liveProblemKey } from './live-problem';

export type Moderation = {
  mute: (peerId: string, kind: 'mic' | 'cam') => Promise<unknown>;
  askUnmute: (peerId: string) => Promise<unknown>;
  remove: (peerId: string) => Promise<unknown>;
};

export function ModerationMenu({ peer, actions }: { peer: PeerView; actions: Moderation }) {
  const t = useTranslations('meeting.inroom.moderation');
  const tm = useTranslations('meeting.inroom');
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  const run = (job: () => Promise<unknown>) =>
    job().catch((error) => toast.error(tm(liveProblemKey(error))));

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('menu', { name: peer.name })}>
            <EllipsisVerticalIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            disabled={!peer.mic}
            onSelect={() => void run(() => actions.mute(peer.id, 'mic'))}
          >
            {t('muteMic')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!peer.cam}
            onSelect={() => void run(() => actions.mute(peer.id, 'cam'))}
          >
            {t('muteCam')}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={peer.mic}
            onSelect={() => void run(() => actions.askUnmute(peer.id))}
          >
            {t('askUnmute')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            {t('remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ActionDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('removeTitle', { name: peer.name })}
        description={t('removeBody')}
        confirmLabel={t('removeConfirm')}
        pending={pending}
        onConfirm={() => {
          setPending(true);
          void run(() => actions.remove(peer.id)).finally(() => {
            setPending(false);
            setConfirming(false);
          });
        }}
      />
    </>
  );
}
