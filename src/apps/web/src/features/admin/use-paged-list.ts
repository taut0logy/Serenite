'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Page<T> {
  items: T[];
  next?: string | undefined;
}

export function usePagedList<F, T>(
  fetchPage: (filter: F, cursor?: string) => Promise<Page<T>>,
  filter: F,
) {
  const [items, setItems] = useState<T[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');
  const latest = useRef(0);
  const fetcher = useRef(fetchPage);
  fetcher.current = fetchPage;
  const key = JSON.stringify(filter);

  const load = useCallback(async () => {
    const run = ++latest.current;
    setFailed(false);
    setMore('idle');
    try {
      const page = await fetcher.current(JSON.parse(key) as F);
      if (run !== latest.current) return;
      setItems(page.items);
      setNext(page.next);
    } catch {
      if (run !== latest.current) return;
      setItems(null);
      setFailed(true);
    }
  }, [key]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    const run = latest.current;
    setMore('loading');
    try {
      const page = await fetcher.current(JSON.parse(key) as F, next);
      if (run !== latest.current) return;
      setItems((current) => [...(current ?? []), ...page.items]);
      setNext(page.next);
      setMore('idle');
    } catch {
      if (run === latest.current) setMore('failed');
    }
  };

  return { items, hasMore: next !== undefined, failed, more, load, loadMore };
}
