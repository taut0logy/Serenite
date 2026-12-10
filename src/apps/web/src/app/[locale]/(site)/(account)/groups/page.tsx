import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { requireSession } from '@/features/account/require-session';
import { GroupList } from '@/features/groups/group-list';
import { Recommendations } from '@/features/groups/recommendations';
import { Link } from '@/i18n/navigation';

export async function generateMetadata() {
  return { title: (await getTranslations('groups'))('title') };
}

export default async function Page() {
  const t = await getTranslations('groups');
  await requireSession();
  return (
    <PageContainer className="grid max-w-5xl gap-10 py-8 sm:py-12">
      <PageHeader
        title={t('title')}
        description={t('intro')}
        actions={
          <Button asChild variant="outline">
            <Link href="/groups/mine">{t('actions.mine')}</Link>
          </Button>
        }
      />
      <Recommendations />
      <GroupList />
    </PageContainer>
  );
}
