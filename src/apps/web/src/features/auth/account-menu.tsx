'use client';

import { Loader2Icon, LogOutIcon, UserIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Link, useRouter } from '@/i18n/navigation';
import { authClient } from './auth-client';

export function AccountMenu() {
  const t = useTranslations('auth.menu');
  const router = useRouter();
  const { data, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <span role="status" className="flex size-touch items-center justify-center">
        <Loader2Icon className="size-4 animate-spin" aria-hidden />
        <span className="sr-only">{t('loading')}</span>
      </span>
    );
  }

  if (!data) {
    return (
      <Button asChild variant="outline">
        <Link href="/sign-in">{t('signIn')}</Link>
      </Button>
    );
  }

  const signOut = async () => {
    const ok = await authClient.signOut().then(
      ({ error }) => !error,
      () => false,
    );
    if (ok) router.replace('/');
    else toast.error(t('signOutFailed'));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('open')}>
          <UserIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="grid gap-1">
          <span className="truncate">{data.user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">
            {data.user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account">
            <UserIcon aria-hidden />
            {t('account')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon aria-hidden />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
