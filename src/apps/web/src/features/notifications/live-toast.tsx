'use client';

import { useEffect, useRef } from 'react';
import { NOTIFICATION_KINDS, notificationPath } from '@serenite/contracts';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { usePathname, useRouter } from '@/i18n/navigation';
import { notificationKey } from './notification-text';
import { listInbox } from './notifications-api';
import { type LiveNotification } from './notifications-provider';
import { useNotificationEvent } from './use-notification-event';

export function LiveToast() {
  const t = useTranslations('notifications');
  const router = useRouter();
  const pathname = usePathname();
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  });

  const announce = async ({ id, kind }: LiveNotification) => {
    const page = await listInbox().catch(() => null);
    const item = page?.items.find((i) => i.id === id);
    const path = item ? notificationPath(kind, item.ref) : '/notifications';
    if (path === here.current) return;
    toast(t(notificationKey(kind)), {
      action: { label: t('open'), onClick: () => router.push(path) },
    });
  };
  useNotificationEvent(NOTIFICATION_KINDS, (n) => void announce(n));
  return null;
}
