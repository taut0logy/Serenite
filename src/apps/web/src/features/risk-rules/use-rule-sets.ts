'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { rulesApi, type RuleSet } from './rules-api';

export function useRuleSets() {
  const [sets, setSets] = useState<RuleSet[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setSets([...(await rulesApi.list())].sort((a, b) => b.version - a.version));
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { sets, failed, load };
}
