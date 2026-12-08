'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadFailed } from '@/components/load-failed';
import { LoadingStatus } from '@/components/loading-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { getResearchConsent, setResearchConsent } from './research-consent-api';
import { ResearchConsentDialog } from './research-consent-dialog';

export function ResearchConsentSection() {
  const t = useTranslations('results.research');
  const problem = useProblemMessage();
  const [consented, setConsented] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setConsented((await getResearchConsent()).consented);
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setLoadError(cause);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const change = async (next: boolean) => {
    if (busy.current || consented === null) return;
    busy.current = true;
    const before = consented;
    setSaveError(null);
    setConsented(next);
    try {
      setConsented((await setResearchConsent(next)).consented);
    } catch (cause) {
      redirectIfUnauthorized(cause);
      setConsented(before);
      setSaveError(cause);
    } finally {
      busy.current = false;
    }
  };

  return (
    <AccountSection title={t('title')} description={t('description')}>
      {loadError != null && (
        <LoadFailed
          message={`${t('loadFailed')} ${problem(loadError)}`}
          onRetry={() => void load()}
        />
      )}
      {consented === null && loadError == null && <LoadingStatus className="p-2" />}
      {consented !== null && (
        <>
          <p role="status">{consented ? t('on') : t('off')}</p>
          {consented && <p className="text-sm text-muted-foreground">{t('offNote')}</p>}
          <div role="alert">
            {saveError != null && (
              <Alert variant="destructive">
                <AlertDescription>
                  {t('failed')} {problem(saveError)}
                </AlertDescription>
              </Alert>
            )}
          </div>
          <Button
            variant="outline"
            size="lg"
            className="h-auto min-h-touch justify-self-start py-2 whitespace-normal"
            onClick={() => (consented ? void change(false) : setAsking(true))}
          >
            {consented ? t('turnOff') : t('review')}
          </Button>
          <ResearchConsentDialog
            open={asking}
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false);
              void change(true);
            }}
          />
        </>
      )}
    </AccountSection>
  );
}
