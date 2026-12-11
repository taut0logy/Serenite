'use client';

import { LoadingStatus } from '@/components/loading-status';
import { useState, type ReactNode } from 'react';
import type { Bytes } from '@serenite/crypto';
import { VaultLoadError } from './vault-load-error';
import { VaultSetup } from './vault-setup';
import { VaultUnlock } from './vault-unlock';
import { useVault } from './use-vault';

const PANEL =
  'grid gap-5 rounded-lg border-2 border-foreground bg-card p-5 shadow-[8px_8px_0_var(--color-teal)] sm:p-8';

export function VaultGate({
  userId,
  children,
}: {
  userId: string;
  children: (key: Bytes) => ReactNode;
}) {
  const { state, reload } = useVault(userId);
  const [unlocked, setUnlocked] = useState<Bytes | null>(null);

  if (state.kind === 'loading') {
    return <LoadingStatus />;
  }
  if (state.kind === 'error') return <VaultLoadError onRetry={() => void reload()} />;
  if (state.kind === 'none')
    return (
      <section className={PANEL}>
        <VaultSetup
          userId={userId}
          onDone={(key) => {
            setUnlocked(key);
            void reload();
          }}
          onStale={() => void reload()}
        />
      </section>
    );
  const key = state.key ?? unlocked;
  if (key) return children(key);
  if (state.vault.mode === 'passphrase') {
    return (
      <section className={PANEL}>
        <VaultUnlock
          userId={userId}
          vault={state.vault}
          onUnlocked={setUnlocked}
          onStale={() => void reload()}
        />
      </section>
    );
  }
  return null;
}
