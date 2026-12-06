'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { usePoll } from './use-poll';

type State<T> =
  { status: 'loading' } | { status: 'ready'; data: T } | { status: 'failed'; failure: unknown };

// Loads once, then refreshes on a timer; a failed refresh keeps what is already on screen.
export function useLive<T>(fetcher: () => Promise<T>, intervalMs: number) {
  const [state, setState] = useState<State<T>>({ status: 'loading' });

  const load = useCallback(async () => {
    try {
      setState({ status: 'ready', data: await fetcher() });
    } catch (failure) {
      redirectIfUnauthorized(failure);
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

  return { state, reload: load, retry };
}
