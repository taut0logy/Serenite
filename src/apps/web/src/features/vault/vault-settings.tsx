'use client';

import { Loader2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { VaultLoadError } from './vault-load-error';
import { VaultSetup } from './vault-setup';
import { VaultSwitch } from './vault-switch';
import { useVault } from './use-vault';

export function VaultSettings({ userId }: { userId: string }) {
  const t = useTranslations('vault.settings');
  const status = useTranslations('status');
  const { state, reload } = useVault(userId);

  if (state.kind === 'loading') {
    return (
      <div role="status" className="flex justify-center p-8">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">{status('loading')}</span>
      </div>
    );
  }
  if (state.kind === 'error') return <VaultLoadError onRetry={() => void reload()} />;
  if (state.kind === 'none') return <VaultSetup userId={userId} onDone={() => void reload()} />;
  return (
    <div className="grid gap-6">
      <p>
        <span className="text-muted-foreground">{t('current')}: </span>
        <strong>{t(state.vault.mode === 'managed' ? 'modeManaged' : 'modePassphrase')}</strong>
      </p>
      <VaultSwitch
        key={state.vault.version}
        userId={userId}
        vault={state.vault}
        deviceKey={state.key}
        onDone={() => void reload()}
      />
    </div>
  );
}
