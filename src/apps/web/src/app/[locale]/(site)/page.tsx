import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';

export default function HomePage() {
  const t = useTranslations('home');
  return (
    <PageContainer className="grid gap-3 py-10 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('title')}</h1>
      <p className="max-w-prose text-lg text-muted-foreground">{t('intro')}</p>
    </PageContainer>
  );
}
