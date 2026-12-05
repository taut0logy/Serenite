'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { authClient } from '@/features/auth/auth-client';
import { FormError } from '@/features/auth/form-error';
import { settleAuthed } from '@/features/auth/unauthorized';
import { SubmitButton } from '@/features/auth/submit-button';
import { TextField } from '@/features/auth/text-field';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { totpCodeSchema } from './schemas';

export function TotpSetup({
  uri,
  onVerified,
  onCancel,
}: {
  uri: string;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('account.twoFactor');
  const account = useTranslations('account');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const form = useForm({
    resolver: zodResolver(totpCodeSchema(validation)),
    defaultValues: { code: '' },
  });
  const secret = new URL(uri).searchParams.get('secret') ?? '';

  const onSubmit = async ({ code }: { code: string }) => {
    const { error } = await settleAuthed(() => authClient.twoFactor.verifyTotp({ code }));
    if (error) form.setError('root', { message: problem(error) });
    else onVerified();
  };

  return (
    <div className="grid gap-4">
      <p className="text-sm">{t('scan')}</p>
      <QRCodeSVG
        value={uri}
        size={176}
        marginSize={2}
        role="img"
        aria-label={t('qrLabel')}
        className="h-auto max-w-full justify-self-start"
      />
      <p className="grid gap-1 text-sm">
        <span className="text-muted-foreground">{t('secretLabel')}</span>
        <code className="break-all font-mono">{secret}</code>
      </p>
      <Button asChild variant="link" className="justify-self-start">
        <a href={uri}>{t('openApp')}</a>
      </Button>
      <Form {...form}>
        <form
          method="post"
          onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
          noValidate
          className="grid gap-4"
        >
          <FormError />
          <TextField
            name="code"
            label={t('codeLabel')}
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
          />
          <div className="flex flex-wrap gap-2">
            <SubmitButton label={t('verify')} pendingLabel={common('submitting')} />
            <Button type="button" variant="ghost" onClick={onCancel}>
              {account('cancel')}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
