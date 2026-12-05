import { getTranslations } from 'next-intl/server';
import { AccountHub } from '@/features/account/account-hub';
import { requireSession } from '@/features/account/require-session';

export async function generateMetadata() {
  return { title: (await getTranslations('account'))('title') };
}

export default async function Page() {
  await requireSession('/account');
  return <AccountHub />;
}
