'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { authClient } from '@/features/auth/auth-client';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { SubmitButton } from '@/features/auth/submit-button';
import { settleAuthed } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { Link } from '@/i18n/navigation';
import { AccountSection } from './account-section';
import { changePasswordSchema } from './schemas';
import { useHasPassword } from './use-has-password';

function ChangeForm() {
  const t = useTranslations('account.password');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const form = useForm({
    resolver: zodResolver(changePasswordSchema(validation)),
    defaultValues: { current: '', next: '' },
  });
  const onSubmit = async ({ current, next }: { current: string; next: string }) => {
    const { error } = await settleAuthed(() =>
      authClient.changePassword({
        currentPassword: current,
        newPassword: next,
        revokeOtherSessions: true,
      }),
    );
    if (error) return form.setError('root', { message: problem(error) });
    toast.success(t('saved'));
    form.reset();
  };
  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        <FormError />
        <PasswordField name="current" label={t('current')} autoComplete="current-password" />
        <PasswordField
          name="next"
          label={t('new')}
          autoComplete="new-password"
          hint={common('passwordHint')}
        />
        <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
      </form>
    </Form>
  );
}

export function PasswordSection() {
  const t = useTranslations('account.password');
  const account = useTranslations('account');
  const { has, failed, retry } = useHasPassword();
  return (
    <AccountSection title={t('title')} description={t('description')}>
      {failed && (
        <div className="grid gap-3">
          <p>{account('checkFailed')}</p>
          <Button variant="outline" className="justify-self-start" onClick={() => void retry()}>
            {account('retry')}
          </Button>
        </div>
      )}
      {has === true && <ChangeForm />}
      {has === false && (
        <>
          <p>{t('none')}</p>
          <Button asChild variant="outline" className="justify-self-start">
            <Link href="/forgot-password">{t('set')}</Link>
          </Button>
        </>
      )}
    </AccountSection>
  );
}
