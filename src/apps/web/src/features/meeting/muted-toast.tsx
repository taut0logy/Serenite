'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MeetingState } from './meeting-reducer';

export function MutedToast({
  state,
  onUnmute,
}: {
  state: Pick<MeetingState, 'muted' | 'asked' | 'peers'>;
  onUnmute: () => void;
}) {
  const t = useTranslations('meeting.inroom.muted');
  const { muted, asked, peers } = state;
  const who = useRef('');
  who.current = peers.find((p) => p.role === 'facilitator')?.name ?? t('someone');
  const unmute = useRef(onUnmute);
  unmute.current = onUnmute;

  useEffect(() => {
    if (muted) toast(t(muted.kind, { name: who.current }));
  }, [muted, t]);

  useEffect(() => {
    if (asked)
      toast(t('asked', { name: who.current }), {
        action: { label: t('unmute'), onClick: () => unmute.current() },
      });
  }, [asked, t]);

  return null;
}
