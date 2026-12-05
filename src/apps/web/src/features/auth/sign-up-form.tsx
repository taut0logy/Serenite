'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { Form, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { AuthLink } from './auth-link';
import { AltchaField, type AltchaHandle } from './altcha-field';
import { AuthCard } from './auth-card';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { PasswordField } from './password-field';
import { problemKey, settle } from './problem';
import { signUpSchema, type SignUpValues } from './schemas';
import { SocialButtons } from './social-buttons';
import type { SocialProvider } from './social-providers';
import { useNext } from './use-next';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useProblemMessage } from './use-problem-message';

export function SignUpForm({ providers }: { providers: SocialProvider[] }) {
  const { carry } = useNext();
  const t = useTranslations('auth.signUp');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const altcha = useRef<AltchaHandle | null>(null);
  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema(validation)),
    defaultValues: { name: '', email: '', password: '', website: '', altcha: '' },
  });

  const onSubmit = async (values: SignUpValues) => {
    const { error: failure } = await settle(() =>
      authClient.$fetch('/sign-up/email', {
        method: 'POST',
        body: { ...values, callbackURL: carry('/verify-email?verified=1') },
      }),
    );
    if (!failure) return;
    altcha.current?.reset();
    form.setValue('altcha', '');
    if (problemKey(failure) === 'email_not_allowed') {
      form.setError('email', { message: problem(failure) }, { shouldFocus: true });
    } else form.setError('root', { message: problem(failure) });
  };

  const onInvalid = (errors: FieldErrors<SignUpValues>) => {
    if (Object.keys(errors).join() === 'altcha') altcha.current?.focus();
  };

  if (form.formState.isSubmitSuccessful) {
    return (
      <AuthCard
        focusTitle
        title={t('sent.title')}
        description={t('sent.description', { email: form.getValues('email') })}
        footer={<AuthLink href={carry('/sign-in')}>{common('backToSignIn')}</AuthLink>}
      >
        <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
          <MailCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('sent.hint')}
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t('title')}
      description={t('description')}
      footer={
        <>
          <span className="text-muted-foreground">{t('haveAccount')}</span>
          <AuthLink href={carry('/sign-in')}>{t('signIn')}</AuthLink>
        </>
      }
    >
      <SocialButtons providers={providers} />
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit, onInvalid)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <TextField name="name" label={t('name')} autoComplete="name" />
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
            autoComplete="new-password"
            hint={common('passwordHint')}
          />
          <div aria-hidden className="sr-only">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              {...form.register('website')}
            />
          </div>
          <FormField
            control={form.control}
            name="altcha"
            render={({ field }) => (
              <FormItem>
                <AltchaField onChange={field.onChange} ref={altcha} />
                <FormMessage />
              </FormItem>
            )}
          />
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        </form>
      </Form>
    </AuthCard>
  );
}
