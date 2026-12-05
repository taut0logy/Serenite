'use client';

import { useEffect, useState } from 'react';
import { authClient } from '@/features/auth/auth-client';

export function useHasPassword(): boolean | null {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    void authClient.listAccounts().then(
      ({ data }) => setHas(data ? data.some((a) => a.providerId === 'credential') : null),
      () => setHas(null),
    );
  }, []);
  return has;
}
