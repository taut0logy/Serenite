import { ThemeSwitcher } from '@/components/theme/theme-switcher';
import { AccountMenu } from '@/features/auth/account-menu';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { BrandLink } from './brand-link';
import { HelpLink } from './help-link';
import { LocaleSwitcher } from './locale-switcher';
import { MobileNav } from './mobile-nav';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-foreground bg-background">
      <div className="flex min-h-header items-center gap-1 px-4 sm:px-6">
        <MobileNav />
        <BrandLink />
        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <HelpLink className="hidden md:inline-flex" />
          <div className="hidden items-center gap-1 sm:flex">
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
