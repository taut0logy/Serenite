'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { isAppPath } from './nav-items';
import { NavLinks } from './nav-links';

export function useAppPath() {
  return isAppPath(usePathname());
}

export function AppSidebar() {
  const t = useTranslations('shell');
  if (!useAppPath()) return null;
  return (
    <aside className="hidden w-64 shrink-0 border-r-2 border-foreground lg:block">
      <nav
        aria-label={t('nav.label')}
        className="sticky top-header max-h-[calc(100dvh-var(--header-height))] overflow-y-auto px-4 py-6"
      >
        <NavLinks />
        <Link
          href="/credits"
          className="mt-8 inline-flex min-h-touch items-center px-3 text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {t('credits')}
        </Link>
      </nav>
    </aside>
  );
}
