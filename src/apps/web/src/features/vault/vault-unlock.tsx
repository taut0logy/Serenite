'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ConfirmCheckbox } from '@/components/confirm-checkbox';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { bip39RecoveryPhrase as recovery } from './bip39-recovery-phrase';
import { unwrapWithPassphrase, unwrapWithRecovery, type Bytes } from '@serenite/crypto';
import { saveDeviceKey } from './device-key-store';
import { PassphraseFlow } from './passphrase-flow';
import { unlockSchema } from './schemas';
import type { StoredVault } from './vault-api';
import { VaultReset } from './vault-reset';

type Method = 'passphrase' | 'recovery';
type Recovered = { key: Bytes; phrase: Bytes };

export function VaultUnlock({
  userId,
  vault,
  onUnlocked,
  onStale,
}: {
  userId: string;
  vault: Extract<StoredVault, { mode: 'passphrase' }>;
  onUnlocked: (key: Bytes, version: number) => void;
  onStale: () => void;
}) {
  const t = useTranslations('vault.unlock');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const [method, setMethod] = useState<Method>('passphrase');
  const [recovered, setRecovered] = useState<Recovered | null>(null);
  const [resetting, setResetting] = useState(false);
  const form = useForm({
    resolver: zodResolver(unlockSchema(validation, method)),
    defaultValues: { secret: '', remember: false },
  });

  const onSubmit = async ({ secret, remember }: { secret: string; remember: boolean }) => {
    try {
      if (method === 'passphrase') {
        const key = await unwrapWithPassphrase(vault, secret);
        if (remember) await saveDeviceKey(userId, key, vault.version);
        return onUnlocked(key, vault.version);
      }
      const phrase = recovery.toBytes(secret.split(/\s+/));
      setRecovered({ key: await unwrapWithRecovery(vault, phrase), phrase });
    } catch {
      form.setError('root', {
        message: t(method === 'passphrase' ? 'wrongPassphrase' : 'wrongRecovery'),
      });
    }
  };

  const switchMethod = () => {
    setMethod(method === 'passphrase' ? 'recovery' : 'passphrase');
    form.reset({ secret: '', remember: form.getValues('remember') });
  };

  if (resetting) {
    return (
      <VaultReset
        userId={userId}
        version={vault.version}
        onSaved={onStale}
        onStale={onStale}
        onCancel={() => setResetting(false)}
      />
    );
  }
  if (recovered) {
    return (
      <PassphraseFlow
        userId={userId}
        masterKey={recovered.key}
        version={vault.version + 1}
        knownRecovery={recovered.phrase}
        onSaved={(key) => {
          onUnlocked(key, vault.version + 1);
          onStale();
        }}
        onStale={onStale}
      />
    );
  }
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="section-title">{t('title')}</h3>
        <p className="text-sm">
          {t(method === 'passphrase' ? 'description' : 'recoveryDescription')}
        </p>
        <FormError />
        {method === 'passphrase' ? (
          <PasswordField name="secret" label={t('passphrase')} autoComplete="current-password" />
        ) : (
          <TextField
            name="secret"
            label={t('recovery')}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
        {method === 'passphrase' && <ConfirmCheckbox name="remember" label={t('remember')} />}
        <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={switchMethod}>
            {t(method === 'passphrase' ? 'useRecovery' : 'usePassphrase')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setResetting(true)}>
            {t('lostBoth')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
