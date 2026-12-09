'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { isFresh } from '@/features/account/is-fresh';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { authClient } from '@/features/auth/auth-client';
import { fromBase64Url, toBase64Url, type Bytes } from '@serenite/crypto';
import { clearDeviceKey } from './device-key-store';
import { PassphraseFlow } from './passphrase-flow';
import { saveManagedVault, type StoredVault } from './vault-api';
import { useVaultFailure } from './use-vault-failure';
import { VaultUnlock } from './vault-unlock';

type Step = 'idle' | 'reauth' | 'unlock' | 'passphrase';

export function VaultSwitch({
  userId,
  vault,
  deviceKey,
  onDone,
}: {
  userId: string;
  vault: StoredVault;
  deviceKey: Bytes | null;
  onDone: () => void;
}) {
  const t = useTranslations('vault.settings');
  const failure = useVaultFailure(onDone);
  const { data } = authClient.useSession();
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toManaged = vault.mode === 'passphrase';
  const key = vault.mode === 'managed' ? null : deviceKey;

  const saveManaged = async (masterKey: Bytes, version = vault.version) => {
    setBusy(true);
    try {
      await saveManagedVault(version + 1, toBase64Url(masterKey));
      await clearDeviceKey(userId);
      toast.success(t('managedSaved'));
      onDone();
    } catch (e) {
      const f = failure(e);
      if (f && 'reauth' in f) setStep('reauth');
      else if (f) setError(f.message);
      setBusy(false);
    }
  };

  const start = () => {
    setError(null);
    if (!data || !isFresh(data.session.createdAt)) return setStep('reauth');
    if (!toManaged) return setStep('passphrase');
    if (key) void saveManaged(key);
    else setStep('unlock');
  };

  if (step === 'reauth') return <ReauthNotice />;
  if (step === 'unlock' && vault.mode === 'passphrase') {
    return (
      <VaultUnlock
        userId={userId}
        vault={vault}
        onUnlocked={(k, v) => void saveManaged(k, v)}
        onStale={onDone}
      />
    );
  }
  if (step === 'passphrase' && vault.mode === 'managed') {
    return (
      <PassphraseFlow
        userId={userId}
        masterKey={fromBase64Url(vault.masterKey)}
        version={vault.version + 1}
        onStale={onDone}
        onSaved={() => {
          toast.success(t('passphraseSaved'));
          onDone();
        }}
      />
    );
  }
  return (
    <div className="grid gap-3">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <p className="text-sm">{t(toManaged ? 'toManagedHint' : 'toPassphraseHint')}</p>
      <Button variant="outline" className="justify-self-start" disabled={busy} onClick={start}>
        {t(toManaged ? 'toManaged' : 'toPassphrase')}
      </Button>
    </div>
  );
}
