import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/features/account/require-session';
import { MembersBoard } from '@/features/admin/groups/members-board';

export async function generateMetadata() {
  return { title: (await getTranslations('admin.members'))('metaTitle') };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession();
  return <MembersBoard groupId={id} />;
}
