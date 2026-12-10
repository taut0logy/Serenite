import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { PersonView } from '@/features/admin/users/person-view';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.users.person'))('title') };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession();
  return <PersonView id={id} />;
}
