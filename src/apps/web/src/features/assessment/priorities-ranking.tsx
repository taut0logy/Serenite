'use client';

import { PRIORITIES, type Priority } from '@serenite/assessment-banks';
import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { STEP_PANEL } from './step-panel';

const move = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
};

export function PrioritiesRanking({
  canUndo,
  onSubmit,
  onUndo,
}: {
  canUndo: boolean;
  onSubmit: (ranking: Priority[]) => void;
  onUndo: () => void;
}) {
  const t = useTranslations('assessment.priorities');
  const [ranked, setRanked] = useState<Priority[]>([]);
  const rest = PRIORITIES.filter((p) => !ranked.includes(p));
  const name = (p: Priority) => t(`names.${p}`);
  return (
    <section className={STEP_PANEL} aria-labelledby="priorities-title">
      <h2 id="priorities-title" className="section-title">
        {t('title')}
      </h2>
      <p className="text-sm text-muted-foreground">{t('hint')}</p>
      <ol aria-label={t('ranked')} className="grid gap-2">
        {ranked.map((p, i) => (
          <li
            key={p}
            className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-foreground bg-background p-2"
          >
            <span className="min-w-0 flex-1 font-medium">
              {t('position', { n: i + 1, name: name(p) })}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label={t('up', { name: name(p) })}
              disabled={i === 0}
              onClick={() => setRanked(move(ranked, i, i - 1))}
            >
              <ArrowUpIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={t('down', { name: name(p) })}
              disabled={i === ranked.length - 1}
              onClick={() => setRanked(move(ranked, i, i + 1))}
            >
              <ArrowDownIcon aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('remove', { name: name(p) })}
              onClick={() => setRanked(ranked.filter((x) => x !== p))}
            >
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      {rest.length > 0 && (
        <div role="group" aria-label={t('unranked')} className="grid gap-2">
          {rest.map((p) => (
            <Button
              key={p}
              variant="outline"
              size="lg"
              className="h-auto justify-start py-3 text-start whitespace-normal"
              onClick={() => setRanked([...ranked, p])}
            >
              {t('add', { name: name(p) })}
            </Button>
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {t('count', { n: ranked.length })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          disabled={ranked.length !== PRIORITIES.length}
          onClick={() => onSubmit(ranked)}
        >
          {t('continue')}
        </Button>
        {canUndo && (
          <Button variant="ghost" onClick={onUndo}>
            {t('undo')}
          </Button>
        )}
      </div>
    </section>
  );
}
