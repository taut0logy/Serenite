import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { requireSession } from '@/features/account/require-session';
import { PreferencesForm } from '@/features/notifications/preferences-form';
import { PushPanel } from '@/features/notifications/push-panel';

export async function generateMetadata() {
  return { title: (await getTranslations('notifications.settings'))('title') };
}

export default async function Page() {
  const t = await getTranslations('notifications.settings');
  await requireSession();
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </div>
      <PushPanel />
      <PreferencesForm />
    </PageContainer>
  );
}
