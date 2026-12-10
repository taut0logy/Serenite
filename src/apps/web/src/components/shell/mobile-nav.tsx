'use client';

import { MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { authClient } from '@/features/auth/auth-client';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { ThemeSwitcher } from '@/components/theme/theme-switcher';
import { useAppPath } from './app-sidebar';
import { HelpLink } from './help-link';
import { LocaleSwitcher } from './locale-switcher';
import { NavLinks } from './nav-links';

export function MobileNav() {
  const t = useTranslations('shell');
  const [open, setOpen] = useState(false);
  const { data } = authClient.useSession();
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('-ml-2', useAppPath() && 'lg:hidden')}
          aria-label={t('menu.open')}
        >
          <MenuIcon aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" closeLabel={t('menu.close')} aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>{t('menu.title')}</SheetTitle>
        </SheetHeader>
        <nav aria-label={t('nav.label')} className="overflow-y-auto px-3 pb-6">
          {data ? (
            <NavLinks onNavigate={close} />
          ) : (
            <div className="grid gap-2 px-1">
              <Button asChild size="lg">
                <Link href="/sign-up" onClick={close}>
                  {t('signUp')}
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/sign-in" onClick={close}>
                  {t('signIn')}
                </Link>
              </Button>
            </div>
          )}
          <HelpLink className="mt-6 w-full" />
        </nav>
        <div className="mt-auto flex items-center gap-1 border-t px-4 py-3 sm:hidden">
          <LocaleSwitcher />
          <ThemeSwitcher />
        </div>
      </SheetContent>
    </Sheet>
  );
}
