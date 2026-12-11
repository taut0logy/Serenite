'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ExpiredNotice } from '../diary/expired-notice';
import { companionApi } from './companion-api';
import { isExpired } from './use-assistant-problem';
import { EmptyNote } from '@/components/empty-note';

type Row = Awaited<ReturnType<typeof companionApi.recentConversations>>[number];
const DAYS = 30;

export function TranscriptsSection() {
  const t = useTranslations('companionSettings.transcripts');
  const p = useTranslations('assistantProblems');
  const format = useFormatter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
      setRows(await companionApi.recentConversations(since));
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  const remove = async (id: string) => {
    setBusy(id);
    setExpired(false);
    try {
      await companionApi.deleteConversation(id);
      toast.success(t('deleted'));
      await load();
    } catch (cause) {
      if (isExpired(cause)) setExpired(true);
      else toast.error(t('deleteFailed'));
    }
    setBusy(null);
  };

  return (
    <AccountSection title={t('title')} description={t('body')}>
      {failed ? (
        <LoadFailed message={t('loadFailed')} onRetry={() => void load()} />
      ) : !rows ? (
        <LoadingStatus />
      ) : rows.length === 0 ? (
        <EmptyNote>{t('empty')}</EmptyNote>
      ) : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-border bg-card p-3"
            >
              <span>{t('item', { date: day(r.startedAt) })}</span>
              <Button
                variant="outline"
                disabled={busy !== null}
                aria-label={t('deleteLabel', { date: day(r.startedAt) })}
                onClick={() => void remove(r.id)}
              >
                {t('delete')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {expired && <ExpiredNotice message={p('expired')} action={p('signIn')} />}
    </AccountSection>
  );
}
