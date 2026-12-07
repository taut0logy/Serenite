'use client';

import { useEffect, useRef } from 'react';
import type { NotificationKind } from '@serenite/contracts';
import { useNotifications, type LiveNotification } from './notifications-provider';

export function useNotificationEvent(
  kinds: readonly NotificationKind[],
  cb: (n: LiveNotification) => void,
): void {
  const { subscribe } = useNotifications();
  const latest = useRef(cb);
  useEffect(() => {
    latest.current = cb;
  });
  const key = kinds.join(',');
  useEffect(
    () =>
      subscribe((n) => {
        if (key.split(',').includes(n.kind)) latest.current(n);
      }),
    [subscribe, key],
  );
}
