'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { settleAuthed } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { AccountSection } from './account-section';
import { SessionRow, type SessionInfo } from './session-row';

export function SessionsSection({ currentId }: { currentId: string }) {
  const t = useTranslations('account.sessions');
  const problem = useProblemMessage();
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await settleAuthed(() => authClient.listSessions());
    setFailed(Boolean(error));
    if (data) setSessions(data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<{ error: unknown }>, done: string) => {
    setBusy(true);
    const { error } = await settleAuthed(action);
    if (error) toast.error(problem(error));
    else toast.success(done);
    await load();
    setBusy(false);
  };

  const others = sessions?.some((s) => s.id !== currentId) ?? false;

  return (
    <AccountSection title={t('title')} description={t('description')}>
      {failed && (
        <Alert variant="destructive">
          <AlertDescription className="grid gap-3">
            <p>{t('loadFailed')}</p>
            <Button variant="outline" className="justify-self-start" onClick={() => void load()}>
              {t('retry')}
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {!sessions && !failed && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Loader2Icon className="size-4 animate-spin" aria-hidden />
          {t('loading')}
        </p>
      )}
      {sessions && (
        <ul className="grid gap-3">
          {sessions.map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              current={s.id === currentId}
              busy={busy}
              onRevoke={() =>
                void run(() => authClient.revokeSession({ token: s.token }), t('revoked'))
              }
            />
          ))}
        </ul>
      )}
      {others && (
        <Button
          variant="outline"
          className="justify-self-start"
          disabled={busy}
          onClick={() => void run(() => authClient.revokeOtherSessions(), t('revokedOthers'))}
        >
          {t('revokeOthers')}
        </Button>
      )}
    </AccountSection>
  );
}
