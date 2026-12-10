'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Form } from '@/components/ui/form';
import { authClient } from '@/features/auth/auth-client';
import { FormError } from '@/features/auth/form-error';
import { problemKey } from '@/features/auth/problem';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { settleAuthed } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { AccountSection } from './account-section';
import { emailChangedPath } from './account-paths';
import { ReauthNotice } from './reauth-notice';
import { changeEmailSchema } from './schemas';

export function EmailChangeSection({ email }: { email: string }) {
  const t = useTranslations('account.emailChange');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const locale = useLocale();
  const [sent, setSent] = useState(false);
  const [reauth, setReauth] = useState(false);
  const form = useForm({
    resolver: zodResolver(changeEmailSchema(validation, email)),
    defaultValues: { email: '' },
  });

  const onSubmit = async ({ email: newEmail }: { email: string }) => {
    setReauth(false);
    const { error } = await settleAuthed(() =>
      authClient.changeEmail({ newEmail, callbackURL: emailChangedPath(locale) }),
    );
    if (problemKey(error) === 'reauthentication_required') return setReauth(true);
    if (error) return form.setError('root', { message: problem(error) });
    setSent(true);
    form.reset();
  };

  return (
    <AccountSection title={t('title')} description={t('description')}>
      <p className="text-sm">
        <span className="text-muted-foreground">{t('current')}: </span>
        <span className="break-all">{email}</span>
      </p>
      {reauth && <ReauthNotice />}
      {sent && (
        <Alert role="status">
          <AlertDescription>{t('sent')}</AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => {
            setSent(false);
            void form.handleSubmit(onSubmit)(e);
          }}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <TextField name="email" label={t('newEmail')} type="email" autoComplete="email" />
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        </form>
      </Form>
    </AccountSection>
  );
}
