import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { ContactsPage } from '@/features/companion/contacts-page';

export async function generateMetadata() {
  return { title: (await getTranslations('companionContacts'))('title') };
}

export default async function Page() {
  await requireSession();
  return <ContactsPage />;
}
