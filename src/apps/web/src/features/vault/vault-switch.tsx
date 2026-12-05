'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { isFresh } from '@/features/account/is-fresh';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { authClient } from '@/features/auth/auth-client';
import { problemKey } from '@/features/auth/problem';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { fromBase64Url, toBase64Url, type Bytes } from './crypto';
import { clearDeviceKey } from './device-key-store';
import { PassphraseFlow } from './passphrase-flow';
import { saveManagedVault, type StoredVault } from './vault-api';
import { VaultUnlock } from './vault-unlock';

const NEXT = '/account/private-entries';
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
  const problem = useProblemMessage();
  const { data } = authClient.useSession();
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const toManaged = vault.mode === 'passphrase';
  const key = vault.mode === 'managed' ? null : deviceKey;

  const saveManaged = async (dataKey: Bytes) => {
    setBusy(true);
    try {
      await saveManagedVault(vault.version + 1, toBase64Url(dataKey));
      await clearDeviceKey(userId);
      toast.success(t('managedSaved'));
      onDone();
    } catch (e) {
      if (problemKey(e) === 'reauthentication_required') setStep('reauth');
      else setError(e);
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

  if (step === 'reauth') return <ReauthNotice next={NEXT} />;
  if (step === 'unlock' && vault.mode === 'passphrase') {
    return <VaultUnlock userId={userId} wrapped={vault} onUnlocked={(k) => void saveManaged(k)} />;
  }
  if (step === 'passphrase' && vault.mode === 'managed') {
    return (
      <PassphraseFlow
        userId={userId}
        dataKey={fromBase64Url(vault.masterKey)}
        version={vault.version + 1}
        reauthNext={NEXT}
        onSaved={() => {
          toast.success(t('passphraseSaved'));
          onDone();
        }}
      />
    );
  }
  return (
    <div className="grid gap-3">
      {error !== null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{problem(error)}</AlertDescription>
        </Alert>
      )}
      <p className="text-sm">{t(toManaged ? 'toManagedHint' : 'toPassphraseHint')}</p>
      <Button variant="outline" className="justify-self-start" disabled={busy} onClick={start}>
        {t(toManaged ? 'toManaged' : 'toPassphrase')}
      </Button>
    </div>
  );
}
