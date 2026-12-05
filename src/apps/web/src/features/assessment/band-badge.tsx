import { useTranslations } from 'next-intl';
import type { Band } from '@serenite/assessment-banks';

export function BandBadge({ band }: { band: Band }) {
  const t = useTranslations('results.band');
  return (
    <span className="inline-flex min-h-8 items-center rounded-full border px-3 text-sm font-medium">
      {t(`${band}.label`)}
    </span>
  );
}
