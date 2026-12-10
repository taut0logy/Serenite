'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { isAppPath } from './nav-items';
import { NavLinks } from './nav-links';

export function useAppPath() {
  return isAppPath(usePathname());
}

export function AppSidebar() {
  const t = useTranslations('shell.nav');
  if (!useAppPath()) return null;
  return (
    <aside className="hidden w-64 shrink-0 border-r lg:block">
      <nav
        aria-label={t('label')}
        className="sticky top-header max-h-[calc(100dvh-var(--header-height))] overflow-y-auto px-4 py-6"
      >
        <NavLinks />
      </nav>
    </aside>
  );
}
