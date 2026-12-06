import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { GroupEditor } from '@/features/group-admin/group-editor';
import { ManageGate } from '@/features/group-admin/manage-gate';

export async function generateMetadata() {
  return { title: (await getTranslations('groupAdmin.editor'))('title') };
}

export default async function Page({ params }: { params: Promise<{ groupId: string }> }) {
  const t = await getTranslations('groupAdmin.editor');
  const { groupId } = await params;
  await requireSession();
  return (
    <PageContainer className="grid max-w-3xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <ManageGate>
        <GroupEditor groupId={groupId} />
      </ManageGate>
    </PageContainer>
  );
}
