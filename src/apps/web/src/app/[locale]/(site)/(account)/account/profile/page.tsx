import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { ProfilePanel } from '@/features/account/profile-panel';

export async function generateMetadata() {
  return { title: (await getTranslations('account.nav'))('profile') };
}

export default async function Page() {
  await requireSession();
  return <ProfilePanel />;
}
