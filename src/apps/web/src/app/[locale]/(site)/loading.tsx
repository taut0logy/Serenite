import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';

export default function Loading() {
  const t = useTranslations('status');
  return (
    <div role="status" className="flex flex-1 items-center justify-center p-8">
      <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
