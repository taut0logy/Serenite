import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { AdminOverview } from '@/features/admin/admin-overview';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.overview'))('title') };
}

export default async function Page() {
  await requireSession();
  return <AdminOverview />;
}
