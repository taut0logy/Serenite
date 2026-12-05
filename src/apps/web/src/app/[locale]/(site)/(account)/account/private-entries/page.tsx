import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { PrivateEntries } from '@/features/vault/private-entries';

export async function generateMetadata() {
  return { title: (await getTranslations('vault'))('title') };
}

export default async function Page() {
  await requireSession('/account/private-entries');
  return <PrivateEntries />;
}
