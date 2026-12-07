'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { MeetingState } from './meeting-reducer';

export function TimeNotice({ notice }: { notice: MeetingState['notice'] }) {
  const t = useTranslations('meeting.time');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!notice) return null;
  const minutes = Math.max(1, Math.ceil((new Date(notice.until).getTime() - now) / 60_000));
  return (
    <Alert role="status">
      <AlertDescription className="text-foreground">
        {t(notice.kind === 'time_warning' ? 'warning' : 'absent', { minutes })}
      </AlertDescription>
    </Alert>
  );
}
