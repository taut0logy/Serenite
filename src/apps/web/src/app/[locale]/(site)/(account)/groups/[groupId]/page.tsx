import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { GroupDetail } from '@/features/groups/group-detail';

export async function generateMetadata() {
  return { title: (await getTranslations('groups'))('detail.title') };
}

export default async function Page({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  await requireSession();
  return (
    <PageContainer className="grid max-w-3xl gap-6 py-8 sm:py-12">
      <GroupDetail id={groupId} />
    </PageContainer>
  );
}
