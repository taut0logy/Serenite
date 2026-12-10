import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { CrisisBoard } from '@/features/admin/crisis/crisis-board';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.crisis'))('title') };
}

export default async function Page() {
  const t = await getTranslations('admin.crisis');
  await requireSession();
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <CrisisBoard />
    </div>
  );
}
