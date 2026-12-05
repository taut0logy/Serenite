'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { problemKey } from '@/features/auth/problem';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { generateDataKey, toBase64Url } from './crypto';
import { PassphraseFlow } from './passphrase-flow';
import { saveManagedVault } from './vault-api';
import { VaultChoice, type VaultMode } from './vault-choice';

export function VaultSetup({ userId, onDone }: { userId: string; onDone: () => void }) {
  const t = useTranslations('vault');
  const problem = useProblemMessage();
  const [dataKey] = useState(generateDataKey);
  const [mode, setMode] = useState<VaultMode | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const choose = async (choice: VaultMode) => {
    setError(null);
    if (choice === 'passphrase') return setMode(choice);
    setPending(true);
    try {
      await saveManagedVault(1, toBase64Url(dataKey));
      onDone();
    } catch (e) {
      setError(e);
      setPending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      {error !== null &&
        (problemKey(error) === 'reauthentication_required' ? (
          <ReauthNotice next="/account/private-entries" />
        ) : (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{problem(error)}</AlertDescription>
          </Alert>
        ))}
      {mode === 'passphrase' ? (
        <PassphraseFlow
          userId={userId}
          dataKey={dataKey}
          version={1}
          reauthNext="/account/private-entries"
          onSaved={onDone}
        />
      ) : (
        <VaultChoice pending={pending} onContinue={(m) => void choose(m)} />
      )}
    </div>
  );
}
