import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { HomeDashboard } from '@/features/home/home-dashboard';

export async function generateMetadata() {
  return { title: (await getTranslations('dashboard'))('title') };
}

export default async function Page() {
  await requireSession();
  return <HomeDashboard />;
}
