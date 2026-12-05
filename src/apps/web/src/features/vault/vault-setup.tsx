'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { generateMasterKey, toBase64Url, type Bytes } from '@serenite/crypto';
import { PassphraseFlow } from './passphrase-flow';
import { useVaultFailure, type VaultFailure } from './use-vault-failure';
import { saveManagedVault } from './vault-api';
import { VaultChoice, type VaultMode } from './vault-choice';

export function VaultSetup({
  userId,
  onDone,
  onStale,
}: {
  userId: string;
  onDone: (key: Bytes) => void;
  onStale: () => void;
}) {
  const t = useTranslations('vault');
  const failure = useVaultFailure(onStale);
  const [masterKey] = useState(generateMasterKey);
  const [mode, setMode] = useState<VaultMode | null>(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<VaultFailure>(null);

  const choose = async (choice: VaultMode) => {
    setProblem(null);
    if (choice === 'passphrase') return setMode(choice);
    setPending(true);
    try {
      await saveManagedVault(1, toBase64Url(masterKey));
      onDone(masterKey);
    } catch (e) {
      setProblem(failure(e));
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      {problem && 'reauth' in problem && <ReauthNotice />}
      {problem && 'message' in problem && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{problem.message}</AlertDescription>
        </Alert>
      )}
      {mode === 'passphrase' ? (
        <PassphraseFlow
          userId={userId}
          masterKey={masterKey}
          version={1}
          onSaved={onDone}
          onStale={onStale}
        />
      ) : (
        <VaultChoice pending={pending} onContinue={(m) => void choose(m)} />
      )}
    </div>
  );
}
