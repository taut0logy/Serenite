import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { Meeting } from '@/features/meeting/meeting';

export async function generateMetadata() {
  return { title: (await getTranslations('meeting'))('title') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ groupId: string; occurrenceId: string }>;
}) {
  const { groupId, occurrenceId } = await params;
  await requireSession();
  return (
    <PageContainer className="grid max-w-6xl gap-6 py-6 sm:py-10">
      <Meeting groupId={groupId} occurrenceId={occurrenceId} />
    </PageContainer>
  );
}
