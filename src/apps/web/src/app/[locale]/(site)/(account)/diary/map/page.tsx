import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { MapPage } from '@/features/diary/map-page';

export async function generateMetadata() {
  return { title: (await getTranslations('diary.map'))('title') };
}

export default async function Page() {
  await requireSession();
  return <MapPage />;
}
