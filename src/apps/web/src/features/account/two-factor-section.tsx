'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { LoadFailed } from '@/components/load-failed';
import { Button } from '@/components/ui/button';
import { authClient } from '@/features/auth/auth-client';
import { problemKey } from '@/features/auth/problem';
import { settleAuthed } from '@/features/auth/unauthorized';
import { AccountSection } from './account-section';
import { BackupCodes } from './backup-codes';
import { ConfirmPasswordForm } from './confirm-password-form';
import { ReauthNotice } from './reauth-notice';
import { TotpSetup } from './totp-setup';
import { codesOf } from './backup-codes-result';
import { useHasPassword } from './use-has-password';

type Step =
  | { name: 'idle' }
  | { name: 'password' }
  | { name: 'verify'; uri: string; codes: string[] }
  | { name: 'codes'; codes: string[] }
  | { name: 'disable' }
  | { name: 'regenerate' };

export function TwoFactorSection({ enabled }: { enabled: boolean }) {
  const t = useTranslations('account.twoFactor');
  const { has: hasPassword, failed: failedCheck, retry } = useHasPassword();
  const account = useTranslations('account');
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [reauth, setReauth] = useState(false);
  const idle = () => setStep({ name: 'idle' });
  const needsPassword = hasPassword !== false;
  const withPassword = (password: string) => (needsPassword ? { password } : {});
  const reauthOrError = (error: unknown) => {
    if (problemKey(error) !== 'reauthentication_required') return error;
    setReauth(true);
    idle();
  };

  const enable = async (password: string) => {
    const { data, error } = await settleAuthed(() =>
      authClient.twoFactor.enable(withPassword(password)),
    );
    if (error) return reauthOrError(error);
    if (!data || !('totpURI' in data)) return new Error();
    setStep({ name: 'verify', uri: data.totpURI, codes: data.backupCodes });
  };

  const disable = async (password: string) => {
    const { error } = await settleAuthed(() =>
      authClient.twoFactor.disable(withPassword(password)),
    );
    if (error) return reauthOrError(error);
    toast.success(t('disabledToast'));
    idle();
  };

  const regenerate = async (password: string) => {
    const result = codesOf(
      await settleAuthed(() => authClient.twoFactor.generateBackupCodes(withPassword(password))),
    );
    if ('error' in result) return reauthOrError(result.error);
    toast.success(t('regeneratedToast'));
    setStep({ name: 'codes', codes: result.codes });
  };

  return (
    <AccountSection title={t('title')} description={t('description')}>
      {reauth && <ReauthNotice />}
      {failedCheck && <LoadFailed message={account('checkFailed')} onRetry={() => void retry()} />}
      {step.name === 'idle' && (
        <>
          <p role="status" className="text-sm">
            {enabled ? t('on') : t('off')}
          </p>
          {hasPassword !== null && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant={enabled ? 'outline' : 'default'}
                onClick={() => setStep(enabled ? { name: 'disable' } : { name: 'password' })}
              >
                {enabled ? t('disable') : t('enable')}
              </Button>
              {enabled && (
                <Button variant="outline" onClick={() => setStep({ name: 'regenerate' })}>
                  {t('regenerate')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {step.name === 'password' && (
        <ConfirmPasswordForm
          prompt={needsPassword ? t('enablePrompt') : t('enableConfirm')}
          submitLabel={t('enable')}
          needsPassword={needsPassword}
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
      {step.name === 'regenerate' && (
        <ConfirmPasswordForm
          prompt={needsPassword ? t('regeneratePrompt') : t('regenerateConfirm')}
          submitLabel={t('regenerate')}
          needsPassword={needsPassword}
          onConfirm={regenerate}
          onCancel={idle}
        />
      )}
      {step.name === 'disable' && (
        <ConfirmPasswordForm
          prompt={needsPassword ? t('disablePrompt') : t('disableConfirm')}
          submitLabel={t('disable')}
          needsPassword={needsPassword}
          onConfirm={disable}
          onCancel={idle}
        />
      )}
    </AccountSection>
  );
}
