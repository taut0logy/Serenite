'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { AccountSection } from './account-section';

export function LanguageSection() {
  const t = useTranslations('account.language');
  const names = useTranslations('locale.names');
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <AccountSection title={t('title')} description={t('description')}>
      <div className="flex flex-wrap gap-2">
        {routing.locales.map((value) => (
          <Button key={value} asChild variant={value === locale ? 'default' : 'outline'}>
            <Link
              href={pathname}
              locale={value}
              lang={value}
              aria-current={value === locale ? 'true' : undefined}
            >
              {names(value)}
            </Link>
          </Button>
        ))}
      </div>
    </AccountSection>
  );
}
