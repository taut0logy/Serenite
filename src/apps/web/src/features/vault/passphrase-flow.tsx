'use client';

import { useState } from 'react';
import { wrapMasterKey, type Bytes, type WrappedKey } from '@serenite/crypto';
import { saveDeviceKey } from './device-key-store';
import { PassphraseForm } from './passphrase-form';
import { PhraseConfirmForm } from './phrase-confirm-form';
import { bip39RecoveryPhrase as recovery } from './bip39-recovery-phrase';
import { RecoveryPhraseDisplay } from './recovery-phrase-display';
import { savePassphraseVault } from './vault-api';

type Pending = { words: string[]; wrapped: WrappedKey; remember: boolean };

export function PassphraseFlow({
  userId,
  masterKey,
  version,
  knownRecovery,
  onSaved,
  onStale,
}: {
  userId: string;
  masterKey: Bytes;
  version: number;
  knownRecovery?: Bytes;
  onSaved: (key: Bytes) => void;
  onStale: () => void;
}) {
  const [pending, setPending] = useState<Pending | null>(null);

  const persist = async (wrapped: WrappedKey, remember: boolean) => {
    await savePassphraseVault(version, wrapped);
    if (remember) await saveDeviceKey(userId, masterKey, version);
    onSaved(masterKey);
  };

  if (!pending) {
    return (
      <PassphraseForm
        onStale={onStale}
        onSubmit={async (passphrase, remember) => {
          if (knownRecovery) {
            return persist(await wrapMasterKey(masterKey, passphrase, knownRecovery), remember);
          }
          const words = recovery.generate();
          const wrapped = await wrapMasterKey(masterKey, passphrase, recovery.toBytes(words));
          setPending({ words, wrapped, remember });
        }}
      />
    );
  }
  return (
    <div className="grid gap-6">
      <RecoveryPhraseDisplay words={pending.words} />
      <PhraseConfirmForm
        onStale={onStale}
        onSave={() => persist(pending.wrapped, pending.remember)}
      />
    </div>
  );
}
