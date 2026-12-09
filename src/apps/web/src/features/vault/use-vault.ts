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

export async function readVault(userId: string) {
  const vault = await loadVault();
  if (!vault) return null;
  const key =
    vault.mode === 'managed'
      ? fromBase64Url(vault.masterKey)
      : await loadDeviceKey(userId, vault.version);
  return { vault, key };
}

export function useVault(userId: string) {
  const [state, setState] = useState<VaultState>({ kind: 'loading' });

  const reload = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const read = await readVault(userId);
      setState(read ? { kind: 'ready', ...read } : { kind: 'none' });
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
