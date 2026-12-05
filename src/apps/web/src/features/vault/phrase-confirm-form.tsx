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
import { problemKey } from '@/features/auth/problem';
import { SubmitButton } from '@/features/auth/submit-button';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { phraseSavedSchema } from './schemas';

export function PhraseConfirmForm({
  onSave,
  reauthNext,
}: {
  onSave: () => Promise<void>;
  reauthNext: string;
}) {
  const t = useTranslations('vault.setup');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const [reauth, setReauth] = useState(false);
  const form = useForm({
    resolver: zodResolver(phraseSavedSchema(validation)),
    defaultValues: { saved: false },
  });
  const onSubmit = async () => {
    try {
      await onSave();
    } catch (error) {
      if (problemKey(error) === 'reauthentication_required') setReauth(true);
      else form.setError('root', { message: problem(error) });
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
        {reauth && <ReauthNotice next={reauthNext} />}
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
