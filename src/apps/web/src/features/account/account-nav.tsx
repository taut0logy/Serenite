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
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-secondary p-1"
    >
      {ACCOUNT_TABS.map((tab) => {
        const current = pathname === `/account/${tab}`;
        return (
          <Link
            key={tab}
            href={`/account/${tab}`}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-touch items-center rounded-lg px-4 font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:focus-ring',
              current && 'bg-card text-foreground shadow-sm',
            )}
          >
            {t(tab)}
          </Link>
        );
      })}
    </nav>
  );
}
