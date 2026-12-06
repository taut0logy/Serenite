import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { MemberThread } from '@/features/support/member-thread';

export async function generateMetadata() {
  return { title: (await getTranslations('support'))('title') };
}

export default async function Page({ searchParams }: PageProps<'/[locale]/support'>) {
  const t = await getTranslations('support');
  await requireSession();
  const { setup } = await searchParams;
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <MemberThread settingUp={setup === '1'} />
    </PageContainer>
  );
}
