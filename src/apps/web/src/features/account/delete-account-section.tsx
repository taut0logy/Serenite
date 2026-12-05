'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { authClient } from '@/features/auth/auth-client';
import { FormError } from '@/features/auth/form-error';
import { PasswordField } from '@/features/auth/password-field';
import { problemKey } from '@/features/auth/problem';
import { settleAuthed } from '@/features/auth/unauthorized';
import { SubmitButton } from '@/features/auth/submit-button';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { clearAllDeviceKeys } from '@/features/vault/device-key-store';
import { useRouter } from '@/i18n/navigation';
import { AccountSection } from './account-section';
import { ReauthNotice } from './reauth-notice';
import { deleteSchema } from './schemas';
import { useHasPassword } from './use-has-password';

function DeleteForm({ needsPassword, onCancel }: { needsPassword: boolean; onCancel: () => void }) {
  const t = useTranslations('account.delete');
  const account = useTranslations('account');
  const common = useTranslations('auth.common');
  const validation = useTranslations('auth.validation');
  const problem = useProblemMessage();
  const router = useRouter();
  const [reauth, setReauth] = useState(false);
  const form = useForm({
    resolver: zodResolver(deleteSchema(validation, needsPassword)),
    defaultValues: { password: '', confirm: false },
  });

  const onSubmit = async ({ password }: { password: string }) => {
    const { error } = await settleAuthed(() =>
      authClient.deleteUser(needsPassword ? { password } : {}),
    );
    if (!error) {
      await clearAllDeviceKeys();
      return router.replace('/');
    }
    if (problemKey(error) === 'reauthentication_required') setReauth(true);
    else form.setError('root', { message: problem(error) });
  };

  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={(e) => void form.handleSubmit(onSubmit)(e)}
        noValidate
        className="grid gap-4"
      >
        {reauth && <ReauthNotice />}
        <FormError />
        {needsPassword && (
          <>
            <p className="text-sm">{t('passwordPrompt')}</p>
            <PasswordField
              name="password"
              label={common('password')}
              autoComplete="current-password"
            />
          </>
        )}
        <FormField
          control={form.control}
          name="confirm"
          render={({ field }) => (
            <FormItem>
              <div className="flex min-h-touch items-center gap-3">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <FormLabel className="flex-1 py-2">{t('confirm')}</FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-wrap gap-2">
          <SubmitButton
            label={t('submit')}
            pendingLabel={common('submitting')}
            variant="destructive"
          />
          <Button type="button" variant="ghost" onClick={onCancel}>
            {account('cancel')}
          </Button>
        </div>
      </form>
    </Form>
  );
}

export function DeleteAccountSection() {
  const t = useTranslations('account.delete');
  const hasPassword = useHasPassword();
  const [open, setOpen] = useState(false);
  return (
    <AccountSection title={t('title')} description={t('description')} tone="danger">
      {open && hasPassword !== null ? (
        <DeleteForm needsPassword={hasPassword} onCancel={() => setOpen(false)} />
      ) : (
        <Button
          variant="destructive"
          className="justify-self-start"
          disabled={hasPassword === null}
          onClick={() => setOpen(true)}
        >
          {t('start')}
        </Button>
      )}
    </AccountSection>
  );
}
