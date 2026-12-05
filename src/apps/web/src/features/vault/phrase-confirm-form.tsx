'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { ConfirmCheckbox } from '@/components/confirm-checkbox';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { SubmitButton } from '@/features/auth/submit-button';
import { useVaultFailure } from './use-vault-failure';
import { phraseSavedSchema } from './schemas';

export function PhraseConfirmForm({
  onSave,
  onStale,
}: {
  onSave: () => Promise<void>;
  onStale: () => void;
}) {
  const t = useTranslations('vault.setup');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const failure = useVaultFailure(onStale);
  const [reauth, setReauth] = useState(false);
  const form = useForm({
    resolver: zodResolver(phraseSavedSchema(validation)),
    defaultValues: { saved: false },
  });
  const onSubmit = async () => {
    try {
      await onSave();
    } catch (error) {
      const f = failure(error);
      if (f && 'reauth' in f) setReauth(true);
      else if (f) form.setError('root', { message: f.message });
    }
  };
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        {reauth && <ReauthNotice />}
        <FormError />
        <ConfirmCheckbox name="saved" label={t('saved')} />
        <SubmitButton label={t('finish')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
