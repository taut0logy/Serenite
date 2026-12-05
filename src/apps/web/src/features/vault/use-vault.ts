'use client';

import { useCallback, useEffect, useState } from 'react';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { fromBase64Url, type Bytes } from '@serenite/crypto';
import { loadDeviceKey } from './device-key-store';
import { loadVault, type StoredVault } from './vault-api';

export type VaultState =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'none' }
  | { kind: 'ready'; vault: StoredVault; key: Bytes | null };

export function useVault(userId: string) {
  const [state, setState] = useState<VaultState>({ kind: 'loading' });

  const reload = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const vault = await loadVault();
      if (!vault) return setState({ kind: 'none' });
      const key =
        vault.mode === 'managed'
          ? fromBase64Url(vault.masterKey)
          : await loadDeviceKey(userId, vault.version);
      setState({ kind: 'ready', vault, key });
    } catch (error) {
      redirectIfUnauthorized(error);
      setState({ kind: 'error', error });
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { state, reload };
}
