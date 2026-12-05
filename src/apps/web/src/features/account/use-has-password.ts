'use client';

import { useCallback, useEffect, useState } from 'react';
import { authClient } from '@/features/auth/auth-client';
import { settleAuthed } from '@/features/auth/unauthorized';

export function useHasPassword() {
  const [has, setHas] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    const { data, error } = await settleAuthed(() => authClient.listAccounts());
    if (data) setHas(data.some((a) => a.providerId === 'credential'));
    else if (error) setFailed(true);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { has, failed, retry: load };
}
