'use client';

import { useTranslations } from 'next-intl';
import { authClient } from '@/features/auth/auth-client';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { ACCOUNT_ITEM, MEMBER_ITEMS, STAFF_ITEMS, isCurrent, type NavItem } from './nav-items';

const ALL = [...MEMBER_ITEMS, ...STAFF_ITEMS, ACCOUNT_ITEM];

function NavList({
  items,
  onNavigate,
}: {
  items: readonly NavItem[];
  onNavigate?: (() => void) | undefined;
}) {
  const t = useTranslations('shell.nav');
  const pathname = usePathname();
  return (
    <ul className="grid gap-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const current = isCurrent(pathname, href, ALL);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={current ? 'page' : undefined}
              onClick={onNavigate}
              className={cn(
                'flex min-h-touch items-center gap-3 rounded-lg border-2 border-transparent px-3 text-[0.9375rem] font-medium text-muted-foreground transition-[color,background-color,transform] outline-none hover:translate-x-0.5 hover:bg-accent hover:text-accent-foreground focus-visible:focus-ring',
                current &&
                  'border-ink bg-sun font-semibold text-ink riso-shadow hover:bg-sun hover:text-ink',
              )}
            >
              <Icon aria-hidden className="size-[1.125rem] shrink-0" />
              {t(label)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('shell.nav');
  const { data } = authClient.useSession();
  const roles = String((data?.user as { role?: string } | undefined)?.role ?? '').split(',');
  const staff = STAFF_ITEMS.filter(({ roles: needed }) => needed?.some((r) => roles.includes(r)));
  return (
    <div className="grid gap-6">
      <NavList items={MEMBER_ITEMS} onNavigate={onNavigate} />
      {staff.length > 0 && (
        <div className="grid gap-2">
          <p className="px-3 font-hand text-base text-muted-foreground">{t('staff')}</p>
          <NavList items={staff} onNavigate={onNavigate} />
        </div>
      )}
      <NavList items={[ACCOUNT_ITEM]} onNavigate={onNavigate} />
    </div>
  );
}
