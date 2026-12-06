import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { GroupList } from '@/features/groups/group-list';
import { Recommendations } from '@/features/groups/recommendations';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export async function generateMetadata() {
  return { title: (await getTranslations('groups'))('title') };
}

export default async function Page() {
  const t = await getTranslations('groups');
  await requireSession();
  return (
    <PageContainer className="grid max-w-3xl gap-8 py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <Button asChild variant="outline">
          <Link href="/groups/mine">{t('actions.mine')}</Link>
        </Button>
      </div>
      <Recommendations />
      <GroupList />
    </PageContainer>
  );
}
