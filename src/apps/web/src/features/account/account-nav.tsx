'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { ACCOUNT_TABS } from './account-paths';

export function AccountNav() {
  const t = useTranslations('account.nav');
  const pathname = usePathname();
  return (
    <nav
      aria-label={t('label')}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg border-2 border-foreground bg-card p-1"
    >
      {ACCOUNT_TABS.map((tab) => {
        const current = pathname === `/account/${tab}`;
        return (
          <Link
            key={tab}
            href={`/account/${tab}`}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-touch items-center rounded-md px-4 font-semibold text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:focus-ring',
              current && 'bg-sun text-ink hover:bg-sun hover:text-ink',
            )}
          >
            {t(tab)}
          </Link>
        );
      })}
    </nav>
  );
}
