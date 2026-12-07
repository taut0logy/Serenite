import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { InboxList } from '@/features/notifications/inbox-list';

export async function generateMetadata() {
  return { title: (await getTranslations('notifications'))('title') };
}

export default async function Page() {
  const t = await getTranslations('notifications');
  await requireSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <InboxList />
    </PageContainer>
  );
}
