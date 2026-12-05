'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Link, useRouter } from '@/i18n/navigation';
import { AuthCard } from './auth-card';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { PasswordField } from './password-field';
import { problemKey, settle } from './problem';
import { resetPasswordSchema, type ResetPasswordValues } from './schemas';
import { SubmitButton } from './submit-button';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';

export function ResetPasswordLinkInvalid() {
  const t = useTranslations('auth.resetPassword.invalid');
  const { carry } = useNext();
  return (
    <AuthCard focusTitle title={t('title')} description={t('description')}>
      <Button asChild>
        <Link href={carry('/forgot-password')}>{t('action')}</Link>
      </Button>
    </AuthCard>
  );
}

export function ResetPasswordForm({ token: urlToken }: { token: string }) {
  const [token] = useState(urlToken);
  const t = useTranslations('auth.resetPassword');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const { carry } = useNext();
  const router = useRouter();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    // Next installs its replaceState patch in its own effect, so wait a tick to go through it.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('token')) return;
      url.searchParams.delete('token');
      window.history.replaceState(window.history.state, '', url);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema(validation)),
    defaultValues: { password: '' },
  });

  const onSubmit = async ({ password }: ResetPasswordValues) => {
    const { error } = await settle(() =>
      authClient.resetPassword({ newPassword: password, token }),
    );
    if (!error) return router.replace(carry('/sign-in?reset=1'));
    if (problemKey(error) === 'invalid_token') setExpired(true);
    else form.setError('root', { message: problem(error) });
  };

  if (expired) return <ResetPasswordLinkInvalid />;
  return (
    <AuthCard title={t('title')} description={t('description')}>
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <PasswordField
            name="password"
            label={t('password')}
            autoComplete="new-password"
            hint={common('passwordHint')}
          />
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        </form>
      </Form>
    </AuthCard>
  );
}
