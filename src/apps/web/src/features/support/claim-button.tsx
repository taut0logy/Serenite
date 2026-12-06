'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { claimThread } from './support-api';

export function ClaimButton({
  threadId,
  onDone,
}: {
  threadId: string;
  onDone: (failure: string | null) => Promise<void>;
}) {
  const t = useTranslations('support.claim');
  const problem = useProblemMessage();
  const [pending, setPending] = useState(false);

  const claim = async () => {
    setPending(true);
    let failure: string | null = null;
    try {
      await claimThread(threadId);
    } catch (cause) {
      redirectIfUnauthorized(cause);
      const taken = (cause as { code?: unknown }).code === 'support.already_claimed';
      failure = taken ? t('taken') : problem(cause);
    }
    await onDone(failure);
    setPending(false);
  };

  return (
    <div className="grid justify-items-start gap-3">
      <p>{t('hint')}</p>
      <Button size="lg" disabled={pending} onClick={() => void claim()}>
        {t('action')}
      </Button>
    </div>
  );
}
