'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ReauthNotice } from '@/features/account/reauth-notice';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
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
        <FormField
          control={form.control}
          name="saved"
          render={({ field }) => (
            <FormItem>
              <div className="flex min-h-touch items-center gap-3">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <FormLabel className="flex-1 py-2">{t('saved')}</FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <SubmitButton label={t('finish')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
