import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export function BrandMark() {
  return (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-[0.625rem] bg-primary font-display text-lg leading-none text-primary-foreground"
    >
      S
    </span>
  );
}

export function BrandLink({ href = '/' }: { href?: string }) {
  const t = useTranslations('shell');
  return (
    <Link
      href={href}
      aria-label={t('home')}
      className="flex min-h-touch items-center gap-2.5 rounded-md pr-1 font-display text-xl tracking-tight outline-none focus-visible:focus-ring"
    >
      <BrandMark />
      {t('brand')}
    </Link>
  );
}
