'use client';

import { useState } from 'react';
import { wrapDataKey, type WrappedKey, type Bytes } from './crypto';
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
  reauthNext,
  onSaved,
}: {
  userId: string;
  dataKey: Bytes;
  version: number;
  reauthNext: string;
  onSaved: () => void;
}) {
  const [pending, setPending] = useState<{ words: string[]; wrapped: WrappedKey } | null>(null);

  if (!pending) {
    return (
      <PassphraseForm
        onSubmit={async (passphrase) => {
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
      <PhraseConfirmForm
        reauthNext={reauthNext}
        onSave={async () => {
          await savePassphraseVault(version, pending.wrapped);
          await saveDeviceKey(userId, dataKey);
          onSaved();
        }}
      />
    </div>
  );
}
