'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export function LoadingStatus({ className }: { className?: string }) {
  const t = useTranslations('status');
  return (
    <div role="status" className={cn('flex justify-center p-8', className)}>
      <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
