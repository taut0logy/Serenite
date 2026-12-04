import { useTranslations } from 'next-intl';

export const MAIN_ID = 'main';

export function SkipLink() {
  const t = useTranslations('shell');
  return (
    <a
      href={`#${MAIN_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:flex focus:min-h-touch focus:items-center focus:rounded-md focus:bg-background focus:px-4 focus:text-foreground focus:ring-[3px] focus:ring-ring/50"
    >
      {t('skipToContent')}
    </a>
  );
}
