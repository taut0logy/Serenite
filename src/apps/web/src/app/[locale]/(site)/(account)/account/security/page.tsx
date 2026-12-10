import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { SecurityPanel } from '@/features/account/security-panel';

export async function generateMetadata() {
  return { title: (await getTranslations('account.nav'))('security') };
}

export default async function Page() {
  await requireSession();
  return <SecurityPanel />;
}
