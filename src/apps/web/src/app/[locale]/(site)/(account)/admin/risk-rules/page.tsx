import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { ManageGate } from '@/features/group-admin/manage-gate';
import { RulesBoard } from '@/features/risk-rules/rules-board';

export async function generateMetadata() {
  return { title: (await getTranslations('riskRules'))('title') };
}

export default async function Page() {
  const t = await getTranslations('riskRules');
  await requireSession();
  return (
    <PageContainer className="grid max-w-4xl gap-6 py-8 sm:py-12">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <ManageGate adminOnly>
        <RulesBoard />
      </ManageGate>
    </PageContainer>
  );
}
