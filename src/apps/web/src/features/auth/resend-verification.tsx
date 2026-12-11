'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { requestVerification } from './request-verification';
import { useProblemMessage } from './use-problem-message';

export function ResendVerification({ email }: { email: string }) {
  const t = useTranslations('auth.signIn.resend');
  const problem = useProblemMessage();
  const requested = useSearchParams().get('next');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const resend = async () => {
    setSending(true);
    setFailure(null);
    const { error } = await requestVerification(email, requested);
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
      {failure && (
        <p role="alert" className="error-text">
          {failure}
        </p>
      )}
    </>
  );
}
