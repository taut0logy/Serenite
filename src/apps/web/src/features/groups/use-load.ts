'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';

type State<T> = { status: 'loading' | 'ready' | 'failed'; data: T | null; failure: unknown };

// run must be stable; reload(true) refreshes without flashing the loading state.
export function useLoad<T>(run: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ status: 'loading', data: null, failure: null });
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
      try {
        setState({ status: 'ready', data: await run(), failure: null });
      } catch (failure) {
        redirectIfUnauthorized(failure);
        setState((s) => ({ status: 'failed', data: quiet ? s.data : null, failure }));
      }
    },
    [run],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return { ...state, reload: load };
}
