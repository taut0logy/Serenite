'use client';

import { useState } from 'react';
import { wrapDataKey, type Bytes, type WrappedKey } from './crypto';
import { saveDeviceKey } from './device-key-store';
import { PassphraseForm } from './passphrase-form';
import { PhraseConfirmForm } from './phrase-confirm-form';
import { bip39RecoveryPhrase as recovery } from './bip39-recovery-phrase';
import { RecoveryPhraseDisplay } from './recovery-phrase-display';
import { savePassphraseVault } from './vault-api';

export function PassphraseFlow({
  userId,
  dataKey,
  version,
  knownRecovery,
  remember = true,
  onSaved,
  onStale,
}: {
  userId: string;
  dataKey: Bytes;
  version: number;
  knownRecovery?: Bytes;
  remember?: boolean;
  onSaved: () => void;
  onStale: () => void;
}) {
  const [pending, setPending] = useState<{ words: string[]; wrapped: WrappedKey } | null>(null);

  const persist = async (wrapped: WrappedKey) => {
    await savePassphraseVault(version, wrapped);
    if (remember) await saveDeviceKey(userId, dataKey);
    onSaved();
  };

  if (!pending) {
    return (
      <PassphraseForm
        onStale={onStale}
        onSubmit={async (passphrase) => {
          if (knownRecovery) return persist(await wrapDataKey(dataKey, passphrase, knownRecovery));
          const words = recovery.generate();
          const wrapped = await wrapDataKey(dataKey, passphrase, recovery.toBytes(words));
          setPending({ words, wrapped });
        }}
      />
    );
  }
  return (
    <div className="grid gap-6">
      <RecoveryPhraseDisplay words={pending.words} />
      <PhraseConfirmForm onStale={onStale} onSave={() => persist(pending.wrapped)} />
    </div>
  );
}
