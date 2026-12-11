'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ResumeCard({
  busy,
  onContinue,
  onStartOver,
}: {
  busy: boolean;
  onContinue: () => void;
  onStartOver: () => void;
}) {
  const t = useTranslations('assessment.resume');
  const [confirming, setConfirming] = useState(false);
  return (
    <Card className="shadow-[8px_8px_0_var(--color-pink)]">
      <CardHeader>
        <CardTitle asChild className="section-title">
          <h2>{t('title')}</h2>
        </CardTitle>
        <CardDescription>{t('body')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-muted-foreground">{t('note')}</p>
        {confirming ? (
          <div role="group" aria-labelledby="confirm-start-over" className="grid gap-2">
            <p id="confirm-start-over" role="status">
              {t('confirm')}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={busy} onClick={onStartOver}>
                {t('confirmYes')}
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                {t('keep')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={onContinue}>
              {t('continue')}
            </Button>
            <Button size="lg" variant="outline" onClick={() => setConfirming(true)}>
              {t('startOver')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
