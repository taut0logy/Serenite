'use client';

import { useTranslations } from 'next-intl';
import { CopyButton } from '@/components/copy-button';

export function RecoveryPhraseDisplay({ words }: { words: string[] }) {
  const t = useTranslations('vault.setup');
  return (
    <div className="grid gap-4">
      <h3 className="section-title">{t('phraseTitle')}</h3>
      <p className="text-sm">{t('phraseHint')}</p>
      <ol className="grid grid-cols-2 gap-2 font-mono text-sm font-semibold min-[400px]:grid-cols-3">
        {words.map((word, i) => (
          <li key={i} className="rounded-sm border-2 border-ink bg-sun px-3 py-2 text-ink">
            <span className="opacity-60">{i + 1}. </span>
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
