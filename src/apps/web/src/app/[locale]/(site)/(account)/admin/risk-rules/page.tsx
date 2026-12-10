import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { RulesBoard } from '@/features/risk-rules/rules-board';

export async function generateMetadata() {
  return { title: (await getTranslations('riskRules'))('title') };
}

export default async function Page() {
  const t = await getTranslations('riskRules');
  await requireSession();
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <RulesBoard />
    </div>
  );
}
