'use client';

import { useTranslations } from 'next-intl';

const PROMPTS = ['one', 'two', 'three', 'four'] as const;

export function BlankPrompt({ day }: { day: string }) {
  const t = useTranslations('diary.prompts');
  const pick = PROMPTS[Number(day.replaceAll('-', '')) % PROMPTS.length] ?? 'one';
  return <p className="font-hand text-lg leading-snug text-link">{t(pick)}</p>;
}
