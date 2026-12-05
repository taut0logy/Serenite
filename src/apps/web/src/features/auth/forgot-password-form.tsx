'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { AuthLink } from './auth-link';
import { AuthCard } from './auth-card';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { settle } from './problem';
import { emailSchema, type EmailValues } from './schemas';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';

export function ForgotPasswordForm() {
  const t = useTranslations('auth.forgotPassword');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const { carry } = useNext();
  const form = useForm<EmailValues>({
    resolver: zodResolver(emailSchema(validation)),
    defaultValues: { email: '' },
  });
  const backToSignIn = <AuthLink href={carry('/sign-in')}>{common('backToSignIn')}</AuthLink>;

  const onSubmit = async (values: EmailValues) => {
    const { error: failure } = await settle(() =>
      authClient.requestPasswordReset({ ...values, redirectTo: carry('/reset-password') }),
    );
    if (failure) form.setError('root', { message: problem(failure) });
  };

  if (form.formState.isSubmitSuccessful) {
    return (
      <AuthCard
        focusTitle
        title={t('sent.title')}
        description={t('sent.description')}
        footer={backToSignIn}
      />
    );
  }

  return (
    <AuthCard title={t('title')} description={t('description')} footer={backToSignIn}>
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
    </AuthCard>
  );
}
