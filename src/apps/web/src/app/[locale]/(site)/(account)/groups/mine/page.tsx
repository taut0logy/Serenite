import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { MyGroups } from '@/features/groups/my-groups';

export async function generateMetadata() {
  return { title: (await getTranslations('groups'))('mine.title') };
}

export default async function Page() {
  const t = await getTranslations('groups');
  await requireSession();
  return (
    <PageContainer className="grid max-w-3xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('mine.title')}</h1>
      <MyGroups />
    </PageContainer>
  );
}
