'use client';

import { useCallback, useEffect, useState } from 'react';
import { attempt, loadAllGroups } from './admin-api';

type Groups = Awaited<ReturnType<typeof loadAllGroups>>;

export function useManagedGroups(adminView: boolean) {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'failed'; error: unknown }
    | { status: 'ready'; items: Groups }
  >({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await attempt(loadAllGroups);
    setState(
      'data' in result
        ? {
            status: 'ready',
            items: adminView ? result.data : result.data.filter((g) => g.isFacilitator),
          }
        : { status: 'failed', error: result.error },
    );
  }, [adminView]);

  useEffect(() => {
    void load();
  }, [load]);

  return { state, load };
}
