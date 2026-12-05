'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { settleAuthed } from '@/features/auth/unauthorized';
import { AccountSection } from './account-section';
import { BackupCodes } from './backup-codes';
import { ConfirmPasswordForm } from './confirm-password-form';
import { TotpSetup } from './totp-setup';
import { useHasPassword } from './use-has-password';

type Step =
  | { name: 'idle' }
  | { name: 'password' }
  | { name: 'verify'; uri: string; codes: string[] }
  | { name: 'codes'; codes: string[] }
  | { name: 'disable' };

export function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const t = useTranslations('account.twoFactor');
  const { has: hasPassword, failed, retry } = useHasPassword();
  const account = useTranslations('account');
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const idle = () => setStep({ name: 'idle' });

  const enable = async (password: string) => {
    const { data, error } = await settleAuthed(() => authClient.twoFactor.enable({ password }));
    if (error || !data || !('totpURI' in data)) return error ?? new Error();
    setStep({ name: 'verify', uri: data.totpURI, codes: data.backupCodes });
  };

  const disable = async (password: string) => {
    const { error } = await settleAuthed(() => authClient.twoFactor.disable({ password }));
    if (error) return error;
    toast.success(t('disabledToast'));
    idle();
  };

  return (
    <AccountSection title={t('title')} description={t('description')}>
      {failed && <LoadFailed message={account('checkFailed')} onRetry={() => void retry()} />}
      {step.name === 'idle' && (
        <>
          <p role="status" className="text-sm">
            {enabled ? t('on') : t('off')}
          </p>
          {hasPassword === false && <p className="text-sm">{t('needsPassword')}</p>}
          {hasPassword && (
            <Button
              variant={enabled ? 'outline' : 'default'}
              className="justify-self-start"
              onClick={() => setStep(enabled ? { name: 'disable' } : { name: 'password' })}
            >
              {enabled ? t('disable') : t('enable')}
            </Button>
          )}
        </>
      )}
      {step.name === 'password' && (
        <ConfirmPasswordForm
          prompt={t('enablePrompt')}
          submitLabel={t('enable')}
          onConfirm={enable}
          onCancel={idle}
        />
      )}
      {step.name === 'verify' && (
        <TotpSetup
          uri={step.uri}
          onVerified={() => {
            toast.success(t('enabledToast'));
            setStep({ name: 'codes', codes: step.codes });
          }}
          onCancel={idle}
        />
      )}
      {step.name === 'codes' && <BackupCodes codes={step.codes} onDone={idle} />}
      {step.name === 'disable' && (
        <ConfirmPasswordForm
          prompt={t('disablePrompt')}
          submitLabel={t('disable')}
          onConfirm={disable}
          onCancel={idle}
        />
      )}
    </AccountSection>
  );
}
