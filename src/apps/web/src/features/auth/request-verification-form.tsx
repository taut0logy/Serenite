'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { settle } from './problem';
import { emailSchema, type EmailValues } from './schemas';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useProblemMessage } from './use-problem-message';

export function RequestVerificationForm() {
  const t = useTranslations('auth.verifyEmail.invalid');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const form = useForm<EmailValues>({
    resolver: zodResolver(emailSchema(validation)),
    defaultValues: { email: '' },
  });

  const onSubmit = async ({ email }: EmailValues) => {
    const { error } = await settle(() =>
      authClient.sendVerificationEmail({ email, callbackURL: '/verify-email?verified=1' }),
    );
    if (error) form.setError('root', { message: problem(error) });
  };

  if (form.formState.isSubmitSuccessful) return <p role="status">{t('sent')}</p>;
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <FormError />
        <TextField
          name="email"
          label={common('email')}
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
        />
        <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}
