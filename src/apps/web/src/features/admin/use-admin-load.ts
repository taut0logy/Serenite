'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useAdminLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const loader = useRef(load);
  loader.current = load;

  const reload = useCallback(async () => {
    setError(null);
    try {
      setData(await loader.current());
    } catch (failure) {
      setError(failure);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}
