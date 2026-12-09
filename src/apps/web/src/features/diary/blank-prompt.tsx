'use client';

import { useTranslations } from 'next-intl';

const PROMPTS = ['one', 'two', 'three', 'four'] as const;

export function BlankPrompt({ day }: { day: string }) {
  const t = useTranslations('diary.prompts');
  const pick = PROMPTS[Number(day.replaceAll('-', '')) % PROMPTS.length] ?? 'one';
  return <p className="text-sm text-muted-foreground">{t(pick)}</p>;
}
