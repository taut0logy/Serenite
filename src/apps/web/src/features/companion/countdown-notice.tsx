'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { COUNTDOWN_MS, wordsLeft } from './countdown-words';

export function CountdownNotice({ endsAt, onNotNow }: { endsAt: string; onNotNow: () => void }) {
  const t = useTranslations('companion.safety.countdown');
  const end = Date.parse(endsAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, end - now);
  const fraction = Math.min(1, left / COUNTDOWN_MS);
  const circumference = 2 * Math.PI * 18;

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 44 44" className="size-12 shrink-0 -rotate-90 text-primary" aria-hidden>
          <circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="4"
          />
          <circle
            cx="22"
            cy="22"
            r="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - fraction)}
          />
        </svg>
        <p className="min-w-0 break-words">{t('body')}</p>
      </div>
      <p className="font-medium">{t(wordsLeft(left))}</p>
      <Button size="lg" className="justify-self-start" onClick={onNotNow}>
        {t('notNow')}
      </Button>
    </div>
  );
}
