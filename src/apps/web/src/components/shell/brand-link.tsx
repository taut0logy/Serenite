import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export function BrandMark() {
  return (
    <span
      aria-hidden
      className="grid size-8 -rotate-3 place-items-center rounded-sm border-2 border-ink bg-pink font-display text-lg leading-none font-black text-ink [font-stretch:125%]"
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
      className="group flex min-h-touch items-center gap-2.5 rounded-md pr-1 font-display text-xl font-extrabold tracking-tight uppercase outline-none [font-stretch:118%] focus-visible:focus-ring [&>span]:transition-transform hover:[&>span]:rotate-3"
    >
      <BrandMark />
      {t('brand')}
    </Link>
  );
}
