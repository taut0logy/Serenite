'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { loadGroups, type GroupView } from './groups-api';

export function useBrowse() {
  const [items, setItems] = useState<GroupView[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [error, setError] = useState<unknown>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const busy = useRef(false);

  const first = useCallback(async () => {
    setStatus('loading');
    try {
      const page = await loadGroups();
      setItems(page.items);
      setCursor(page.nextCursor);
      setStatus('ready');
    } catch (failure) {
      redirectIfUnauthorized(failure);
      setError(failure);
      setStatus('failed');
    }
  }, []);

  useEffect(() => {
    void first();
  }, [first]);

  const more = useCallback(async () => {
    if (!cursor || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loadGroups(cursor);
      setItems((rows) => [...rows, ...page.items]);
      setCursor(page.nextCursor);
    } catch (failure) {
      redirectIfUnauthorized(failure);
      setError(failure);
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [cursor]);

  return { items, status, error, hasMore: cursor !== null, loadingMore, first, more };
}
