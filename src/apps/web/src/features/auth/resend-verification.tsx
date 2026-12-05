'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from './auth-client';
import { settle } from './problem';
import { useProblemMessage } from './use-problem-message';

export function ResendVerification({ email }: { email: string }) {
  const t = useTranslations('auth.signIn.resend');
  const problem = useProblemMessage();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const resend = async () => {
    setSending(true);
    setFailure(null);
    const { error } = await settle(() =>
      authClient.sendVerificationEmail({ email, callbackURL: '/verify-email?verified=1' }),
    );
    setSending(false);
    if (error) setFailure(problem(error));
    else setSent(true);
  };

  if (sent) return <p role="status">{t('sent')}</p>;
  return (
    <>
      <Button type="button" variant="outline" disabled={sending} onClick={() => void resend()}>
        {sending ? t('sending') : t('action')}
      </Button>
      {failure && <p role="alert">{failure}</p>}
    </>
  );
}
