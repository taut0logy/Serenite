import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/shell/page-header';
import { CrisisResources } from '@/features/assessment/crisis-resources';

export async function generateMetadata() {
  return { title: (await getTranslations('help'))('title') };
}

export default async function Page() {
  const t = await getTranslations('help');
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader title={t('title')} description={t('intro')} />
      <CrisisResources />
      <p className="text-muted-foreground">{t('emergency')}</p>
    </div>
  );
}
