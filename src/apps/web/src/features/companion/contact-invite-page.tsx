'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { LoadingStatus } from '@/components/loading-status';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { contactsApi, type Answer } from './contacts-api';

type State =
  | { kind: 'loading' }
  | { kind: 'gone' }
  | { kind: 'failed' }
  | { kind: 'ask'; name: string; working: boolean; error: boolean }
  | { kind: 'done'; answer: Answer };

const ANSWERS: readonly { answer: Answer; variant: 'default' | 'outline' }[] = [
  { answer: 'accept', variant: 'default' },
  { answer: 'decline', variant: 'outline' },
  { answer: 'never', variant: 'outline' },
];

export function ContactInvitePage({ token }: { token: string }) {
  const t = useTranslations('contactInvite');
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const { senderName } = await contactsApi.invite(token);
      setState({ kind: 'ask', name: senderName, working: false, error: false });
    } catch (cause) {
      const status = (cause as { status?: unknown }).status;
      setState({ kind: status === 404 ? 'gone' : 'failed' });
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (a: Answer, name: string) => {
    setState({ kind: 'ask', name, working: true, error: false });
    try {
      await contactsApi.answer(token, a);
      setState({ kind: 'done', answer: a });
    } catch (cause) {
      if ((cause as { status?: unknown }).status === 404) return setState({ kind: 'gone' });
      setState({ kind: 'ask', name, working: false, error: true });
    }
  };

  return (
    <PageContainer className="grid max-w-xl gap-6 py-10 sm:py-16">
      <h1 className="page-title">{t('title')}</h1>
      {state.kind === 'loading' && <LoadingStatus />}
      {state.kind === 'gone' && <p>{t('unavailable')}</p>}
      {state.kind === 'failed' && (
        <div className="grid gap-3">
          <p role="alert" className="error-text">
            {t('failed')}
          </p>
          <Button variant="outline" className="justify-self-start" onClick={() => void load()}>
            {t('retry')}
          </Button>
        </div>
      )}
      {state.kind === 'ask' && (
        <div className="grid gap-4">
          <p className="break-words">{t('ask', { name: state.name })}</p>
          {state.error && (
            <p role="alert" className="error-text">
              {t('answerFailed')}
            </p>
          )}
          {state.working && <p role="status">{t('working')}</p>}
          <div className="grid gap-3 sm:flex sm:flex-wrap">
            {ANSWERS.map(({ answer: a, variant }) => (
              <Button
                key={a}
                size="lg"
                variant={variant}
                disabled={state.working}
                onClick={() => void answer(a, state.name)}
              >
                {t(a)}
              </Button>
            ))}
          </div>
        </div>
      )}
      {state.kind === 'done' && (
        <div className="grid gap-2" role="status">
          <p>{t(`done.${state.answer}`)}</p>
          <p className="text-muted-foreground">{t('closing')}</p>
        </div>
      )}
    </PageContainer>
  );
}
