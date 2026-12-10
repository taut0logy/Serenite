import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { requireSession } from '@/features/account/require-session';
import { MyGroups } from '@/features/groups/my-groups';
import { Link } from '@/i18n/navigation';

export async function generateMetadata() {
  return { title: (await getTranslations('groups'))('mine.title') };
}

export default async function Page() {
  const t = await getTranslations('groups');
  await requireSession();
  return (
    <PageContainer className="grid max-w-5xl gap-8 py-8 sm:py-12">
      <PageHeader
        title={t('mine.title')}
        description={t('mine.intro')}
        actions={
          <Button asChild variant="outline">
            <Link href="/groups">{t('actions.browse')}</Link>
          </Button>
        }
      />
      <MyGroups />
    </PageContainer>
  );
}
