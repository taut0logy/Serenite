import { ShieldCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function NotRecorded() {
  const t = useTranslations('meeting');
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <ShieldCheckIcon className="size-4 shrink-0" aria-hidden />
      {t('notRecorded')}
    </p>
  );
}
