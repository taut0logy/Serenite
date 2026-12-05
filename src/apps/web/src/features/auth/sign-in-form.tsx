'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Form } from '@/components/ui/form';
import { AuthLink } from './auth-link';
import { useRouter } from '@/i18n/navigation';
import { AuthCard } from './auth-card';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { PasswordField } from './password-field';
import { problemKey, settle } from './problem';
import { ResendVerification } from './resend-verification';
import { signInSchema, type SignInValues } from './schemas';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';
import { markSigningOut } from './unauthorized';

export function SignInForm() {
  const t = useTranslations('auth.signIn');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const router = useRouter();
  const { target, carry } = useNext();
  const params = useSearchParams();
  const passwordReset = params.has('reset');
  const expired = params.get('expired') === '1';
  const [unverified, setUnverified] = useState<string | null>(null);
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema(validation)),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: SignInValues) => {
    setUnverified(null);
    markSigningOut(false);
    const { data, error: failure } = await settle(() => authClient.signIn.email(values));
    if (failure) {
      if (problemKey(failure) === 'email_not_verified') setUnverified(values.email);
      return form.setError('root', { message: problem(failure) });
    }
    if (data && 'twoFactorRedirect' in data) router.push(carry('/two-factor'));
    else router.replace(target);
  };

  return (
    <AuthCard
      title={t('title')}
      description={t('description')}
      footer={
        <>
          <span className="text-muted-foreground">{t('noAccount')}</span>
          <AuthLink href="/sign-up">{t('signUp')}</AuthLink>
        </>
      }
    >
      {(passwordReset || expired) && (
        <Alert role="status">
          <CircleCheckIcon aria-hidden />
          <AlertDescription>{t(passwordReset ? 'passwordReset' : 'expired')}</AlertDescription>
        </Alert>
      )}
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError>{unverified && <ResendVerification email={unverified} />}</FormError>
          <TextField
            name="email"
            label={common('email')}
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
          />
          <PasswordField
            name="password"
            label={common('password')}
            autoComplete="current-password"
          />
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        </form>
      </Form>
      <AuthLink href="/forgot-password">{t('forgot')}</AuthLink>
    </AuthCard>
  );
}
