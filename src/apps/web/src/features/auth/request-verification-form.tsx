'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Form } from '@/components/ui/form';
import { requestVerification } from './request-verification';
import { FormError } from './form-error';
import { emailSchema, type EmailValues } from './schemas';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useProblemMessage } from './use-problem-message';

export function RequestVerificationForm() {
  const t = useTranslations('auth.verifyEmail.invalid');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const requested = useSearchParams().get('next');
  const form = useForm<EmailValues>({
    resolver: zodResolver(emailSchema(validation)),
    defaultValues: { email: '' },
  });

  const onSubmit = async ({ email }: EmailValues) => {
    const { error } = await requestVerification(email, requested);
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
