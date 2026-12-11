'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { describeAgent } from './describe-agent';

export interface SessionInfo {
  id: string;
  token: string;
  createdAt: Date;
  updatedAt: Date;
  userAgent?: string | null | undefined;
}

export function SessionRow({
  session,
  current,
  busy,
  onRevoke,
}: {
  session: SessionInfo;
  current: boolean;
  busy: boolean;
  onRevoke: () => void;
}) {
  const t = useTranslations('account.sessions');
  const format = useFormatter();
  const { browser, os } = describeAgent(session.userAgent);
  const date = (value: Date) =>
    format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3">
      <div className="grid min-w-0 gap-1 text-sm">
        <p className="font-medium">
          {browser && os ? t('device', { browser, os }) : (browser ?? os ?? t('unknownDevice'))}
          {current && <span className="ms-2 text-muted-foreground">({t('thisDevice')})</span>}
        </p>
        <p className="text-muted-foreground">{t('signedIn', { date: date(session.createdAt) })}</p>
        <p className="text-muted-foreground">
          {t('lastActive', { date: date(session.updatedAt) })}
        </p>
      </div>
      {!current && (
        <Button variant="outline" disabled={busy} onClick={onRevoke}>
          {t('revoke')}
        </Button>
      )}
    </li>
  );
}
