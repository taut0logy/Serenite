import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { NotebookPage } from '@/features/companion/notebook-page';

export async function generateMetadata() {
  return { title: (await getTranslations('companion.notebook'))('title') };
}

export default async function Page() {
  await requireSession();
  return <NotebookPage />;
}
