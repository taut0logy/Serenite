'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from './nav-items';

export function NavLinks({
  className,
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations('shell.nav');
  const pathname = usePathname();
  const { data } = authClient.useSession();
  const roles = String((data?.user as { role?: string } | undefined)?.role ?? '').split(',');
  return (
    <ul className={cn('flex gap-1', className)}>
      {NAV_ITEMS.filter(
        ({ roles: needed }) => !needed || needed.some((r) => roles.includes(r)),
      ).map(({ href, label }) => (
        <li key={href}>
          <Button asChild variant="ghost" className="w-full justify-start">
            <Link
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              onClick={onNavigate}
            >
              {t(label)}
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}
