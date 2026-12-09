import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { SettingsPage } from '@/features/companion/settings-page';

export async function generateMetadata() {
  return { title: (await getTranslations('companionSettings'))('title') };
}

export default async function Page() {
  await requireSession();
  return <SettingsPage />;
}
