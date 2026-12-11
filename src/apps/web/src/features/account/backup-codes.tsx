'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/copy-button';

export function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations('account.twoFactor');
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return (
    <div className="grid gap-4">
      <h3 className="font-medium">{t('codesTitle')}</h3>
      <p className="text-sm">{t('codesHint')}</p>
      <ul className="grid grid-cols-1 gap-2 font-mono text-sm min-[400px]:grid-cols-2">
        {codes.map((code) => (
          <li key={code} className="break-all rounded-lg border-2 border-border bg-card px-3 py-2">
            {code}
          </li>
        ))}
      </ul>
      <CopyButton
        text={codes.join('\n')}
        label={t('copy')}
        copied={t('copied')}
        failed={t('copyFailed')}
      />
      <Button className="justify-self-start" onClick={onDone}>
        {t('done')}
      </Button>
    </div>
  );
}
