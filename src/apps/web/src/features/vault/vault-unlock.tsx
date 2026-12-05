'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { bip39RecoveryPhrase as recovery } from './bip39-recovery-phrase';
import { unwrapWithPassphrase, unwrapWithRecovery, type WrappedKey, type Bytes } from './crypto';
import { saveDeviceKey } from './device-key-store';
import { unlockSchema } from './schemas';

type Method = 'passphrase' | 'recovery';

export function VaultUnlock({
  userId,
  wrapped,
  onUnlocked,
}: {
  userId: string;
  wrapped: WrappedKey;
  onUnlocked: (key: Bytes) => void;
}) {
  const t = useTranslations('vault.unlock');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const [method, setMethod] = useState<Method>('passphrase');
  const form = useForm({
    resolver: zodResolver(unlockSchema(validation, method)),
    defaultValues: { secret: '' },
  });

  const onSubmit = async ({ secret }: { secret: string }) => {
    try {
      const key =
        method === 'passphrase'
          ? await unwrapWithPassphrase(wrapped, secret)
          : await unwrapWithRecovery(wrapped, recovery.toBytes(secret.split(/\s+/)));
      await saveDeviceKey(userId, key);
      onUnlocked(key);
    } catch {
      form.setError('root', {
        message: t(method === 'passphrase' ? 'wrongPassphrase' : 'wrongRecovery'),
      });
    }
  };

  const switchMethod = () => {
    setMethod(method === 'passphrase' ? 'recovery' : 'passphrase');
    form.reset({ secret: '' });
  };

  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="font-medium">{t('title')}</h3>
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
        <div className="flex flex-wrap gap-2">
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
          <Button type="button" variant="ghost" onClick={switchMethod}>
            {t(method === 'passphrase' ? 'useRecovery' : 'usePassphrase')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
