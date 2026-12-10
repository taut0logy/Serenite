'use client';

import { SCALES, type BankItem } from '@serenite/assessment-banks';
import { useId, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { FreeTextAnswer } from './free-text-answer';
import { OptionList } from './option-list';

export function ItemScreen({
  item,
  number,
  unclear,
  canUndo,
  onAnswer,
  onFreeText,
  onUndo,
}: {
  item: BankItem;
  number: number;
  unclear: boolean;
  canUndo: boolean;
  onAnswer: (value: number, ms: number) => void;
  onFreeText: (text: string, ms: number) => Promise<void>;
  onUndo: () => void;
}) {
  const t = useTranslations('assessment');
  const locale = useLocale();
  const id = useId();
  const shownAt = useRef(performance.now());
  const elapsed = () => Math.round(performance.now() - shownAt.current);
  const options = SCALES[item.scaleId]?.options ?? [];
  return (
    <section className="grid gap-5 rounded-3xl border bg-card p-5 sm:p-8" aria-labelledby={id}>
      <p role="status" className="text-sm text-muted-foreground">
        {t('progress', { n: number })}
      </p>
      <h2 id={id} className="text-2xl leading-snug [overflow-wrap:anywhere] sm:text-3xl">
        {item.text}
      </h2>
      {locale !== 'en' && <p className="text-sm text-muted-foreground">{t('itemsEnglish')}</p>}
      <OptionList labelledBy={id} options={options} onPick={(v) => onAnswer(v, elapsed())} />
      {!item.safety && (
        <FreeTextAnswer unclear={unclear} onSend={(text) => onFreeText(text, elapsed())} />
      )}
      {canUndo && (
        <Button variant="ghost" className="justify-self-start" onClick={onUndo}>
          {t('undo')}
        </Button>
      )}
    </section>
  );
}
