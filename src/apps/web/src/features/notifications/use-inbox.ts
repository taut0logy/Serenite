'use client';

import { useCallback, useEffect, useState } from 'react';
import { NOTIFICATION_KINDS } from '@serenite/contracts';
import { type InboxItem, listInbox, markRead } from './notifications-api';
import { useNotifications } from './notifications-provider';
import { useNotificationEvent } from './use-notification-event';

type Status = 'loading' | 'ready' | 'failed';

export function useInbox() {
  const { refresh } = useNotifications();
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<InboxItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [moreFailed, setMoreFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const page = await listInbox();
      setItems(page.items);
      setCursor(page.nextCursor);
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const prependNew = async () => {
    const page = await listInbox().catch(() => null);
    if (!page) return;
    setItems((cur) => {
      const seen = new Set(cur.map((i) => i.id));
      return [...page.items.filter((i) => !seen.has(i.id)), ...cur];
    });
  };
  useNotificationEvent(NOTIFICATION_KINDS, () => void prependNew());

  const more = async () => {
    if (!cursor) return;
    setBusy(true);
    setMoreFailed(false);
    try {
      const page = await listInbox(cursor);
      setItems((cur) => [...cur, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      setMoreFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const read = (ids: string[] | 'all') => {
    const now = new Date().toISOString();
    setItems((cur) =>
      cur.map((i) => (ids === 'all' || ids.includes(i.id) ? { ...i, readAt: i.readAt ?? now } : i)),
    );
    return markRead(ids).finally(() => void refresh());
  };

  return { status, items, hasMore: cursor !== null, moreFailed, busy, load, more, read };
}
