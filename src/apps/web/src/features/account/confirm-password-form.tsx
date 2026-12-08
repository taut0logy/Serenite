'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { passwordConfirmSchema } from './schemas';

export function ConfirmPasswordForm({
  prompt,
  submitLabel,
  variant,
  needsPassword = true,
  onConfirm,
  onCancel,
}: {
  prompt: string;
  needsPassword?: boolean;
  submitLabel: string;
  variant?: 'destructive';
  onConfirm: (password: string) => Promise<unknown>;
  onCancel: () => void;
}) {
  const t = useTranslations('account');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const form = useForm({
    resolver: zodResolver(passwordConfirmSchema(validation, needsPassword)),
    defaultValues: { password: '' },
  });
  const onSubmit = async ({ password }: { password: string }) => {
    const error = await onConfirm(password);
    if (error) form.setError('root', { message: problem(error) });
  };
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <p className="text-sm">{prompt}</p>
        <FormError />
        {needsPassword && (
          <PasswordField
            name="password"
            label={common('password')}
            autoComplete="current-password"
          />
        )}
        <div className="flex flex-wrap gap-2">
          <SubmitButton label={submitLabel} pendingLabel={common('submitting')} variant={variant} />
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
