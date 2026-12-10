'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link, usePathname } from '@/i18n/navigation';
import { ACCOUNT_TABS } from './account-paths';

export function AccountNav() {
  const t = useTranslations('account.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')} className="flex flex-wrap gap-2">
      {ACCOUNT_TABS.map((tab) => {
        const current = pathname === `/account/${tab}`;
        return (
          <Button key={tab} asChild variant={current ? 'default' : 'outline'}>
            <Link href={`/account/${tab}`} aria-current={current ? 'page' : undefined}>
              {t(tab)}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
