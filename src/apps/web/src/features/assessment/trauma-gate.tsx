'use client';

import { TRAUMA_EXPOSURE_GATE } from '@serenite/assessment-banks';
import { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { OptionList } from './option-list';

export function TraumaGate({
  canUndo,
  onAnswer,
  onUndo,
}: {
  canUndo: boolean;
  onAnswer: (exposed: boolean) => void;
  onUndo: () => void;
}) {
  const t = useTranslations('assessment');
  const locale = useLocale();
  const id = useId();
  return (
    <section className="grid gap-4" aria-labelledby={id}>
      <h2 id={id} className="text-xl font-semibold">
        {TRAUMA_EXPOSURE_GATE}
      </h2>
      {locale !== 'en' && <p className="text-sm text-muted-foreground">{t('itemsEnglish')}</p>}
      <p className="text-sm text-muted-foreground">{t('gate.hint')}</p>
      <OptionList
        labelledBy={id}
        options={[
          { value: 0, label: t('gate.no') },
          { value: 1, label: t('gate.yes') },
        ]}
        onPick={(v) => onAnswer(v === 1)}
      />
      {canUndo && (
        <Button variant="ghost" className="justify-self-start" onClick={onUndo}>
          {t('undo')}
        </Button>
      )}
    </section>
  );
}
