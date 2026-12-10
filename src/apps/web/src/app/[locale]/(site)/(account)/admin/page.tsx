import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { OverviewBoard } from '@/features/admin/overview/overview-board';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.overview'))('title') };
}

export default async function Page() {
  await requireSession();
  return <OverviewBoard />;
}
