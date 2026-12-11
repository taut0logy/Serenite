'use client';

import { useTranslations } from 'next-intl';
import { CopyButton } from '@/components/copy-button';

export function RecoveryPhraseDisplay({ words }: { words: string[] }) {
  const t = useTranslations('vault.setup');
  return (
    <div className="grid gap-4">
      <h3 className="font-medium">{t('phraseTitle')}</h3>
      <p className="text-sm">{t('phraseHint')}</p>
      <ol className="grid grid-cols-2 gap-2 font-mono text-sm min-[400px]:grid-cols-3">
        {words.map((word, i) => (
          <li key={i} className="rounded-lg border-2 border-border bg-card px-3 py-2">
            <span className="text-muted-foreground">{i + 1}. </span>
            {word}
          </li>
        ))}
      </ol>
      <CopyButton
        text={words.join(' ')}
        label={t('copy')}
        copied={t('copied')}
        failed={t('copyFailed')}
      />
    </div>
  );
}
