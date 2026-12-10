'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { loadMine } from '@/features/support/support-api';
import { Link } from '@/i18n/navigation';

export function CrisisNote({ onDismiss }: { onDismiss: () => void }) {
  const t = useTranslations('diary.crisis');
  const [hasThread, setHasThread] = useState(false);

  useEffect(() => {
    loadMine().then(
      (thread) => setHasThread(thread !== null),
      () => undefined,
    );
  }, []);

  return (
    <section
      role="alert"
      aria-labelledby="diary-crisis-title"
      className="grid gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 sm:p-6"
    >
      <h2 id="diary-crisis-title" className="section-title">
        {t('title')}
      </h2>
      <p>{t('body')}</p>
      <CrisisResources />
      <div className="flex flex-wrap gap-3">
        {hasThread && (
          <Button asChild size="lg">
            <Link href="/support">{t('support')}</Link>
          </Button>
        )}
        <Button variant="outline" size="lg" onClick={onDismiss}>
          {t('dismiss')}
        </Button>
      </div>
    </section>
  );
}
