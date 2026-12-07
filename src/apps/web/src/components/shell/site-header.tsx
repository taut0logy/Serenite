import { useTranslations } from 'next-intl';
import { AccountMenu } from '@/features/auth/account-menu';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { BrandLink } from './brand-link';
import { LocaleSwitcher } from './locale-switcher';
import { MobileNav } from './mobile-nav';
import { NavLinks } from './nav-links';
import { PageContainer } from './page-container';

export function SiteHeader() {
  const t = useTranslations('shell.nav');
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <PageContainer className="flex min-h-header items-center gap-2">
        <MobileNav />
        <BrandLink />
        <nav aria-label={t('label')} className="ml-4 hidden lg:block">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <LocaleSwitcher />
          <NotificationBell />
          <AccountMenu />
        </div>
      </PageContainer>
    </header>
  );
}
