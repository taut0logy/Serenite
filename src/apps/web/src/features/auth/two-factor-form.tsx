'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ConfirmCheckbox } from '@/components/confirm-checkbox';
import { Form } from '@/components/ui/form';
import { AuthLink } from './auth-link';
import { useRouter } from '@/i18n/navigation';
import { AuthCard } from './auth-card';
import { authClient } from './auth-client';
import { FormError } from './form-error';
import { settle } from './problem';
import { twoFactorSchema, type TwoFactorValues } from './schemas';
import { SubmitButton } from './submit-button';
import { TextField } from './text-field';
import { useNext } from './use-next';
import { useProblemMessage } from './use-problem-message';

type Method = 'totp' | 'backup';

export function TwoFactorForm() {
  const t = useTranslations('auth.twoFactor');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const router = useRouter();
  const { target, carry } = useNext();
  const [method, setMethod] = useState<Method>('totp');
  const form = useForm<TwoFactorValues>({
    resolver: zodResolver(twoFactorSchema(validation, method)),
    defaultValues: { code: '', trustDevice: false },
  });

  const onSubmit = async ({ code, trustDevice }: TwoFactorValues) => {
    const verify =
      method === 'totp' ? authClient.twoFactor.verifyTotp : authClient.twoFactor.verifyBackupCode;
    const { error } = await settle(() => verify({ code, trustDevice }));
    if (error) form.setError('root', { message: problem(error) });
    else {
      // guests prefetch protected links and the router caches the redirect
      router.refresh();
      router.replace(target);
    }
  };

  const switchMethod = () => {
    setMethod(method === 'totp' ? 'backup' : 'totp');
    form.reset({ code: '', trustDevice: form.getValues('trustDevice') });
  };

  return (
    <AuthCard
      title={t('title')}
      description={t(`${method}.description`)}
      footer={<AuthLink href={carry('/sign-in')}>{common('backToSignIn')}</AuthLink>}
    >
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          {method === 'totp' ? (
            <TextField
              key="totp"
              name="code"
              label={t('totp.label')}
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              autoFocus
            />
          ) : (
            <TextField
              key="backup"
              name="code"
              label={t('backup.label')}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          )}
          <ConfirmCheckbox name="trustDevice" label={t('trustDevice')} />
          <SubmitButton label={t('submit')} pendingLabel={common('submitting')} />
        </form>
      </Form>
      <Button type="button" variant="ghost" onClick={switchMethod}>
        {t(`${method}.switch`)}
      </Button>
    </AuthCard>
  );
}
