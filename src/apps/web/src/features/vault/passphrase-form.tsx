'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { ConfirmCheckbox } from '@/components/confirm-checkbox';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { passphraseSchema } from './schemas';
import { useVaultFailure } from './use-vault-failure';

export function PassphraseForm({
  onSubmit,
  onStale,
}: {
  onSubmit: (passphrase: string, remember: boolean) => Promise<void>;
  onStale: () => void;
}) {
  const t = useTranslations('vault.setup');
  const unlock = useTranslations('vault.unlock');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const failure = useVaultFailure(onStale);
  const form = useForm({
    resolver: zodResolver(passphraseSchema(validation)),
    defaultValues: { passphrase: '', repeat: '', remember: false },
  });
  const submit = async ({ passphrase, remember }: { passphrase: string; remember: boolean }) => {
    try {
      await onSubmit(passphrase, remember);
    } catch (error) {
      const f = failure(error);
      if (f && 'message' in f) form.setError('root', { message: f.message });
    }
  };
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(submit)(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="section-title">{t('title')}</h3>
        <FormError />
        <PasswordField
          name="passphrase"
          label={t('passphrase')}
          autoComplete="new-password"
          hint={t('hint')}
        />
        <PasswordField name="repeat" label={t('repeat')} autoComplete="new-password" />
        <ConfirmCheckbox name="remember" label={unlock('remember')} />
        <SubmitButton label={t('next')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
