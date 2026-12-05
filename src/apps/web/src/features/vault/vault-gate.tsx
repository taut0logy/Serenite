'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { Bytes } from './crypto';
import { VaultLoadError } from './vault-load-error';
import { VaultSetup } from './vault-setup';
import { VaultUnlock } from './vault-unlock';
import { useVault } from './use-vault';

export function VaultGate({
  userId,
  children,
}: {
  userId: string;
  children: (key: Bytes) => ReactNode;
}) {
  const status = useTranslations('status');
  const { state, reload } = useVault(userId);
  const [unlocked, setUnlocked] = useState<Bytes | null>(null);

  if (state.kind === 'loading') {
    return (
      <div role="status" className="flex justify-center p-8">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">{status('loading')}</span>
      </div>
    );
  }
  if (state.kind === 'error') return <VaultLoadError onRetry={() => void reload()} />;
  if (state.kind === 'none')
    return (
      <VaultSetup userId={userId} onDone={() => void reload()} onStale={() => void reload()} />
    );
  const key = state.key ?? unlocked;
  if (key) return children(key);
  if (state.vault.mode === 'passphrase') {
    return (
      <VaultUnlock
        userId={userId}
        vault={state.vault}
        onUnlocked={setUnlocked}
        onStale={() => void reload()}
      />
    );
  }
  return null;
}
