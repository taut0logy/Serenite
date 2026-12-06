import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { GroupForm } from '@/features/group-admin/group-form';
import { ManageGate } from '@/features/group-admin/manage-gate';

export async function generateMetadata() {
  return { title: (await getTranslations('groupAdmin.form'))('createTitle') };
}

export default async function Page() {
  const t = await getTranslations('groupAdmin.form');
  await requireSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('createTitle')}</h1>
      <ManageGate adminOnly>
        <GroupForm />
      </ManageGate>
    </PageContainer>
  );
}
