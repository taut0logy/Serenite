'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { passphraseSchema } from './schemas';

export function PassphraseForm({ onSubmit }: { onSubmit: (passphrase: string) => Promise<void> }) {
  const t = useTranslations('vault.setup');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const form = useForm({
    resolver: zodResolver(passphraseSchema(validation)),
    defaultValues: { passphrase: '', repeat: '' },
  });
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit((v) => onSubmit(v.passphrase))(e)}
        noValidate
        className="grid gap-4"
      >
        <h3 className="font-medium">{t('title')}</h3>
        <PasswordField
          name="passphrase"
          label={t('passphrase')}
          autoComplete="new-password"
          hint={t('hint')}
        />
        <PasswordField name="repeat" label={t('repeat')} autoComplete="new-password" />
        <SubmitButton label={t('next')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
