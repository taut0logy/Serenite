'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react';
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
import { CrisisResources } from '@/features/assessment/crisis-resources';
import { problemKey, settle } from './problem';
import { ResendVerification } from './resend-verification';
import { signInSchema, type SignInValues } from './schemas';
import { SocialButtons } from './social-buttons';
import { socialError, type SocialProvider } from './social-providers';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';
import { markSigningOut } from './unauthorized';

export function SignInForm({ providers }: { providers: SocialProvider[] }) {
  const t = useTranslations('auth.signIn');
  const common = useTranslations('auth.common');
  const socialMessage = useTranslations('auth.social');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const router = useRouter();
  const { carry, enter } = useNext();
  const params = useSearchParams();
  const passwordReset = params.has('reset');
  const expired = params.get('expired') === '1';
  const social = socialError(params.get('error'));
  const [unverified, setUnverified] = useState<string | null>(null);
  const [suspended, setSuspended] = useState(false);
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema(validation)),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: SignInValues) => {
    setUnverified(null);
    setSuspended(false);
    markSigningOut(false);
    const { data, error: failure } = await settle(() => authClient.signIn.email(values));
    if (failure) {
      if (problemKey(failure) === 'email_not_verified') setUnverified(values.email);
      setSuspended(problemKey(failure) === 'banned_user');
      return form.setError('root', { message: problem(failure) });
    }
    if (data && 'twoFactorRedirect' in data) router.push(carry('/two-factor'));
    else enter();
  };

  return (
    <AuthCard
      title={t('title')}
      description={t('description')}
      footer={
        <>
          <span className="text-muted-foreground">{t('noAccount')}</span>
          <AuthLink href={carry('/sign-up')}>{t('signUp')}</AuthLink>
        </>
      }
    >
      {passwordReset && (
        <Alert role="status">
          <CircleCheckIcon aria-hidden />
          <AlertDescription>{t('passwordReset')}</AlertDescription>
        </Alert>
      )}
      {expired && (
        <Alert role="status">
          <InfoIcon aria-hidden />
          <AlertDescription>{t('expired')}</AlertDescription>
        </Alert>
      )}
      {social && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden />
          <AlertDescription>{socialMessage(`errors.${social}`)}</AlertDescription>
        </Alert>
      )}
      <SocialButtons providers={providers} />
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError>{unverified && <ResendVerification email={unverified} />}</FormError>
          {suspended && (
            <div className="grid gap-3">
              <p className="text-sm">{t('suspendedHelp')}</p>
              <CrisisResources />
            </div>
          )}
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
      <AuthLink href={carry('/forgot-password')}>{t('forgot')}</AuthLink>
    </AuthCard>
  );
}
