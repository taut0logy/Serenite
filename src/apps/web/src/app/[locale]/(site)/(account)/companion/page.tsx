import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { CompanionPage } from '@/features/companion/companion-page';

export async function generateMetadata() {
  return { title: (await getTranslations('companion'))('title') };
}

export default async function Page() {
  await requireSession();
  return <CompanionPage />;
}
