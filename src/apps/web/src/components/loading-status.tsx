'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const DOTS = ['bg-pink', 'bg-teal', 'bg-sun'];

export function LoadingStatus({ className }: { className?: string }) {
  const t = useTranslations('status');
  return (
    <div role="status" className={cn('flex justify-center gap-2 p-8', className)}>
      {DOTS.map((tone, i) => (
        <span
          key={tone}
          aria-hidden
          className={cn('size-3.5 animate-bounce rounded-sm border-2 border-ink', tone)}
          style={{ animationDelay: `${i * 140}ms` }}
        />
      ))}
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
