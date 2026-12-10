import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { PreferencesPanel } from '@/features/account/preferences-panel';

export async function generateMetadata() {
  return { title: (await getTranslations('account.nav'))('preferences') };
}

export default async function Page() {
  await requireSession();
  return <PreferencesPanel />;
}
