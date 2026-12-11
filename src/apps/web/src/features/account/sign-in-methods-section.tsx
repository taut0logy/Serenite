'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { authClient } from '@/features/auth/auth-client';
import { settleAuthed } from '@/features/auth/unauthorized';
import { AccountSection } from './account-section';

const KNOWN = ['credential', 'google', 'github'] as const;
const known = (id: string): id is (typeof KNOWN)[number] =>
  (KNOWN as readonly string[]).includes(id);

export function SignInMethodsSection() {
  const t = useTranslations('account.methods');
  const [methods, setMethods] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    void settleAuthed(() => authClient.listAccounts()).then(({ data, error }) => {
      setFailed(Boolean(error));
      if (data) setMethods([...new Set(data.map((a) => a.providerId))]);
    });
  }, [attempt]);

  return (
    <AccountSection title={t('title')} description={t('description')}>
      {failed && (
        <LoadFailed
          message={t('loadFailed')}
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      )}
      {!failed && !methods && <LoadingStatus />}
      {methods && (
        <ul className="grid gap-2">
          {methods.map((id) => (
            <li key={id} className="rounded-lg border-2 border-border bg-card p-3">
              {known(id) ? t(id) : t('other')}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">{t('linking')}</p>
    </AccountSection>
  );
}
