import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { AssessmentEntry } from '@/features/assessment/assessment-entry';

export async function generateMetadata() {
  return { title: (await getTranslations('assessment'))('title') };
}

export default async function Page() {
  await requireSession();
  return <AssessmentEntry />;
}
