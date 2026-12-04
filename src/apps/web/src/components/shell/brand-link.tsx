import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export function BrandLink() {
  const t = useTranslations('shell');
  return (
    <Link
      href="/"
      aria-label={t('home')}
      className="flex min-h-touch items-center rounded-md px-1 text-lg font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {t('brand')}
    </Link>
  );
}
