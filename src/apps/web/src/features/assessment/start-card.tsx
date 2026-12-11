'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';

export function StartCard({
  completedAt,
  discarded,
  busy,
  onStart,
}: {
  completedAt: string | null;
  discarded: boolean;
  busy: boolean;
  onStart: () => void;
}) {
  const t = useTranslations('assessment.start');
  const format = useFormatter();
  return (
    <Card className="shadow-[8px_8px_0_var(--color-pink)]">
      <CardHeader>
        <CardTitle asChild className="section-title">
          <h2>{t('title')}</h2>
        </CardTitle>
        <CardDescription>{t('body')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {discarded && <p role="status">{t('discarded')}</p>}
        {completedAt && (
          <p role="status">
            {t('completed', {
              date: format.dateTime(new Date(completedAt), { dateStyle: 'long' }),
            })}{' '}
            <Link href="/assessment/results" className="underline underline-offset-4">
              {t('results')}
            </Link>
          </p>
        )}
        <Button size="lg" className="justify-self-start" disabled={busy} onClick={onStart}>
          {completedAt ? t('again') : t('start')}
        </Button>
      </CardContent>
    </Card>
  );
}
