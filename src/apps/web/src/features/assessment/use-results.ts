'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { loadComparison, loadHistory } from './results-api';

type Page = Awaited<ReturnType<typeof loadHistory>>;
export type HistoryItem = Page['items'][number];
type Comparison = Awaited<ReturnType<typeof loadComparison>>['domains'];

export function useResults() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [comparison, setComparison] = useState<Comparison>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [failure, setFailure] = useState<unknown>(null);
  const [comparisonFailed, setComparisonFailed] = useState(false);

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

  return {
    status,
    failure,
    items,
    comparison,
    comparisonFailed,
    load,
  };
}
