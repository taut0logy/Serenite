import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { FailedBoard } from '@/features/admin/failed-events/failed-board';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.failed'))('title') };
}

export default async function Page() {
  const t = await getTranslations('admin.failed');
  await requireSession();
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <FailedBoard />
    </div>
  );
}
