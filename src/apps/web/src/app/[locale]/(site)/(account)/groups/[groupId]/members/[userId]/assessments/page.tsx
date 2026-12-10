import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { ManageGate } from '@/features/group-admin/manage-gate';
import { MemberAssessments } from '@/features/groups/member-assessments';

export async function generateMetadata() {
  return { title: (await getTranslations('groups.memberAssessments'))('title') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ groupId: string; userId: string }>;
}) {
  const t = await getTranslations('groups.memberAssessments');
  const { groupId, userId } = await params;
  await requireSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <ManageGate>
        <MemberAssessments groupId={groupId} userId={userId} />
      </ManageGate>
    </PageContainer>
  );
}
