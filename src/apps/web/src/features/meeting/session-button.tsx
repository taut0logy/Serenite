'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { GroupView } from '@/features/groups/groups-api';

const OPENS_BEFORE_MS = 10 * 60_000;

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function SessionButton({ group }: { group: GroupView }) {
  const t = useTranslations('meeting.button');
  const locale = useLocale();
  const now = useNow(15_000);
  const next = group.nextOccurrence;
  if (!next || !(group.isMember || group.isFacilitator)) return null;
  const starts = new Date(next.startsAt).getTime();
  const ends = new Date(next.endsAt).getTime();
  if (next.session === 'ended') return <p role="status">{t('ended')}</p>;
  const open = next.session === 'live' || (now >= starts - OPENS_BEFORE_MS && now < ends);
  if (!open) {
    const time = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(starts - OPENS_BEFORE_MS));
    return <p className="text-sm text-muted-foreground">{t('opensAt', { time })}</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild size="lg">
        <Link href={`/groups/${group.id}/sessions/${next.id}`}>{t('join')}</Link>
      </Button>
      {next.session === 'live' && (
        <span className="inline-flex min-h-7 items-center gap-2 rounded-full bg-destructive/10 px-3 text-sm font-medium text-destructive before:size-2 before:rounded-full before:bg-destructive">
          {t('live')}
        </span>
      )}
    </div>
  );
}
