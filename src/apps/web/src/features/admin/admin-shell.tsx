'use client';

import { ChevronDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ManageGate } from '@/features/group-admin/manage-gate';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { ADMIN_TABS, isActiveTab } from './admin-tabs';
import { StepUpNotice } from './step-up-notice';

export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  const current = ADMIN_TABS.find((tab) => isActiveTab(tab.href, pathname)) ?? ADMIN_TABS[0];
  return (
    <ManageGate adminOnly>
      <div className="grid gap-6">
        <nav aria-label={t('label')}>
          <div className="hidden flex-wrap gap-x-1 border-b-2 border-foreground lg:flex">
            {ADMIN_TABS.map(({ href, label }) => (
              <Button
                key={href}
                asChild
                variant="ghost"
                className={cn(
                  '-mb-0.5 rounded-b-none border-b-4 border-transparent text-muted-foreground hover:bg-transparent hover:text-foreground',
                  isActiveTab(href, pathname) && 'border-pink font-bold text-foreground',
                )}
              >
                <Link href={href} aria-current={isActiveTab(href, pathname) ? 'page' : undefined}>
                  {t(label)}
                </Link>
              </Button>
            ))}
          </div>
          <div className="lg:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between">
                  {t(current.label)}
                  <ChevronDownIcon aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-(--radix-dropdown-menu-trigger-width)"
              >
                {ADMIN_TABS.map(({ href, label }) => (
                  <DropdownMenuItem key={href} asChild>
                    <Link href={href}>{t(label)}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </nav>
        <StepUpNotice />
        {children}
      </div>
    </ManageGate>
  );
}
