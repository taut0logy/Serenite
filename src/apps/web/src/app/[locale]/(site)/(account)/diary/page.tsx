import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { DiaryPage } from '@/features/diary/diary-page';

export async function generateMetadata() {
  return { title: (await getTranslations('diary'))('title') };
}

export default async function Page() {
  await requireSession();
  return <DiaryPage />;
}
