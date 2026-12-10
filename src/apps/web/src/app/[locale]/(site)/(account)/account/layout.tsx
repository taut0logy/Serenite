import { getTranslations } from 'next-intl/server';
import { PageContainer } from '@/components/shell/page-container';
import { AccountNav } from '@/features/account/account-nav';
import { SignOutButton } from '@/features/account/sign-out-button';

export default async function Layout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('account');
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-muted-foreground">{t('description')}</p>
        </div>
        <SignOutButton />
      </div>
      <AccountNav />
      {children}
    </PageContainer>
  );
}
