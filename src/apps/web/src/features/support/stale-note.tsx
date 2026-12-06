import { useTranslations } from 'next-intl';

export function StaleNote({ stale }: { stale: boolean }) {
  const t = useTranslations('support');
  return stale ? <p className="text-sm text-muted-foreground">{t('stale')}</p> : null;
}
