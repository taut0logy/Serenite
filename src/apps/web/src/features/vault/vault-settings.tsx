'use client';

import { LoadingStatus } from '@/components/loading-status';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { safeNext } from '@/lib/safe-next';
import { VaultLoadError } from './vault-load-error';
import { VaultSetup } from './vault-setup';
import { VaultSwitch } from './vault-switch';
import { useVault } from './use-vault';

export function VaultSettings({ userId }: { userId: string }) {
  const t = useTranslations('vault.settings');
  const { state, reload } = useVault(userId);
  const router = useRouter();
  const requested = useSearchParams().get('next');
  const done = () => (requested === null ? void reload() : router.replace(safeNext(requested)));

  if (state.kind === 'loading') {
    return <LoadingStatus />;
  }
  if (state.kind === 'error') return <VaultLoadError onRetry={() => void reload()} />;
  if (state.kind === 'none')
    return <VaultSetup userId={userId} onDone={done} onStale={() => void reload()} />;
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
