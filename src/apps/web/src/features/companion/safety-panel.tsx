'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { loadMine } from '@/features/support/support-api';
import { Link } from '@/i18n/navigation';
import type { Safety } from './conversation-state';
import { CountdownNotice } from './countdown-notice';

export function SafetyPanel({ safety, onNotNow }: { safety: Safety; onNotNow: () => void }) {
  const t = useTranslations('companion.safety');
  const [hasThread, setHasThread] = useState(false);

  useEffect(() => {
    if (!safety.responderOffered) return;
    loadMine().then(
      (thread) => setHasThread(thread !== null),
      () => undefined,
    );
  }, [safety.responderOffered]);

  if (safety.level < 1 && !safety.resources) return null;
  return (
    <section
      role="alert"
      aria-labelledby="companion-safety-title"
      className="grid gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 sm:p-6"
    >
      <h2 id="companion-safety-title" className="section-title">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <CrisisResources />
      {safety.responderOffered && (
        <div className="grid gap-2">
          <p>{t('responder')}</p>
          {hasThread && (
            <Button asChild size="lg" className="justify-self-start">
              <Link href="/support">{t('support')}</Link>
            </Button>
          )}
        </div>
      )}
      {safety.contactsAlerted ? (
        <p className="font-medium">{t('alerted')}</p>
      ) : (
        safety.countdownEndsAt && (
          <CountdownNotice endsAt={safety.countdownEndsAt} onNotNow={onNotNow} />
        )
      )}
      {safety.stopped && <p>{t('stopped')}</p>}
    </section>
  );
}
