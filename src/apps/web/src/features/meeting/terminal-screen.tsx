'use client';

import { useEffect, useRef } from 'react';
import type { TerminalReason } from '@serenite/contracts';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { TerminalView } from './meeting-reducer';
import { useSignOut } from '@/features/account/use-sign-out';
import { PausedNotice } from '@/features/groups/paused-notice';
import { Link } from '@/i18n/navigation';

const KEYS = {
  denied: 'denied',
  removed: 'removed',
  paused: 'paused',
  membership_ended: 'membershipEnded',
  account_deleted: 'accountDeleted',
  replaced: 'replaced',
  ended: 'ended',
  time_up: 'timeUp',
  facilitator_absent: 'facilitatorAbsent',
  media_failed: 'mediaFailed',
  session_invalid: 'sessionInvalid',
} as const satisfies Record<TerminalView, string>;

export function TerminalScreen({
  reason,
  groupId,
  onAskAgain,
}: {
  reason: TerminalView;
  groupId: string;
  onAskAgain: () => void;
}) {
  const t = useTranslations('meeting.terminal');
  const signOut = useSignOut();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const key = KEYS[reason];
  return (
    <section className="grid min-w-0 justify-items-start gap-4">
      {reason === 'paused' ? (
        <PausedNotice />
      ) : (
        <>
          <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight">
            {t(`${key}.title`)}
          </h1>
          <p role="status">{t(`${key}.body`)}</p>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {(reason === 'denied' || reason === 'replaced') && (
          <Button size="lg" onClick={onAskAgain}>
            {reason === 'replaced' ? t('useHere') : t('askAgain')}
          </Button>
        )}
        {(reason === 'media_failed' || reason === 'session_invalid') && (
          <Button size="lg" onClick={() => window.location.reload()}>
            {t('rejoin')}
          </Button>
        )}
        {reason === 'account_deleted' && (
          <Button size="lg" onClick={() => void signOut()}>
            {t('signOut')}
          </Button>
        )}
        <Button asChild variant="outline" size="lg">
          <Link href={reason === 'denied' ? `/groups/${groupId}` : '/groups/mine'}>
            {reason === 'denied' ? t('toGroup') : t('toMine')}
          </Link>
        </Button>
      </div>
    </section>
  );
}
