import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { ResponderThread } from '@/features/support/responder-thread';

export async function generateMetadata() {
  return { title: (await getTranslations('support.responder'))('title') };
}

export default async function Page({ params }: PageProps<'/[locale]/support/queue/[threadId]'>) {
  const t = await getTranslations('support.responder');
  await requireSession();
  const { threadId } = await params;
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <ResponderThread threadId={threadId} />
    </PageContainer>
  );
}
