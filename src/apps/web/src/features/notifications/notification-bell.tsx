'use client';

import { BellIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useNotifications } from './notifications-provider';

export function NotificationBell() {
  const t = useTranslations('notifications.bell');
  const { signedIn, unread } = useNotifications();
  if (!signedIn) return null;
  const count = unread ?? 0;
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href="/notifications" aria-label={count > 0 ? t('labelUnread', { count }) : t('label')}>
        <BellIcon aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute top-1 right-0 min-w-5 rounded-sm border-2 border-background bg-pink px-1 text-center text-xs leading-4 font-black text-ink"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
