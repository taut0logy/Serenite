'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { latestOnly } from './latest-only';
import { usePoll } from './use-poll';

const STALE_AFTER = 3;

type State<T> =
  { status: 'loading' } | { status: 'ready'; data: T } | { status: 'failed'; failure: unknown };

// Loads once, then refreshes on a timer; a failed refresh keeps what is already on screen.
export function useLive<T>(fetcher: () => Promise<T>, intervalMs: number) {
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  const [misses, setMisses] = useState(0);
  const order = useRef(latestOnly());

  const load = useCallback(async () => {
    const ticket = order.current.start();
    try {
      const data = await fetcher();
      if (!order.current.accept(ticket)) return;
      setMisses(0);
      setState({ status: 'ready', data });
    } catch (failure) {
      redirectIfUnauthorized(failure);
      if (!order.current.accept(ticket)) return;
      setMisses((n) => n + 1);
      setState((prev) => (prev.status === 'ready' ? prev : { status: 'failed', failure }));
    }
  }, [fetcher]);

  useEffect(() => {
    void load();
  }, [load]);
  usePoll(load, intervalMs);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    return load();
  }, [load]);

  return { state, reload: load, retry, stale: misses >= STALE_AFTER };
}
