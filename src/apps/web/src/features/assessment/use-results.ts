'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { loadComparison, loadHistory } from './results-api';

type Page = Awaited<ReturnType<typeof loadHistory>>;
export type HistoryItem = Page['items'][number];
type Comparison = Awaited<ReturnType<typeof loadComparison>>['domains'];

export function useResults() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [comparison, setComparison] = useState<Comparison>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [moreError, setMoreError] = useState<unknown>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const [comparisonFailed, setComparisonFailed] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const compared = loadComparison().then(
        (c) => c.domains,
        (cause) => {
          redirectIfUnauthorized(cause);
          setComparisonFailed(true);
          return null;
        },
      );
      setComparisonFailed(false);
      const page = await loadHistory();
      setItems(page.items);
      setCursor(page.nextCursor);
      setComparison(await compared);
      setStatus('ready');
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailure(cause);
      setStatus('failed');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = useCallback(async () => {
    if (!cursor || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await loadHistory(cursor);
      setItems((rows) => [...rows, ...page.items]);
      setCursor(page.nextCursor);
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setMoreError(cause);
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [cursor]);

  return {
    status,
    failure,
    items,
    comparison,
    comparisonFailed,
    hasMore: cursor !== null,
    loadingMore,
    moreError,
    load,
    loadMore,
  };
}
