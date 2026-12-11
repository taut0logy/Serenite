import { LockIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type * as React from 'react';
import { cn } from '@/lib/utils';
import { Title, WRAP } from './paths';

const MOOD = ['bg-mood-1', 'bg-mood-2', 'bg-mood-3', 'bg-mood-4', 'bg-mood-5'];

function Place({
  title,
  body,
  tone,
  children,
}: {
  title: string;
  body: string;
  tone: string;
  children: React.ReactNode;
}) {
  return (
    <article className="group grid content-start gap-4 rounded-lg border-2 border-foreground bg-card p-6 transition-transform duration-200 hover:-translate-y-0.5 sm:p-8">
      <h3 className="font-display text-2xl leading-tight font-black [font-stretch:112%]">
        {title}
      </h3>
      <p className="text-muted-foreground">{body}</p>
      <div
        aria-hidden
        className={cn(
          'halftone mt-2 grid content-start gap-3 rounded-lg border-2 border-ink p-5 text-ink',
          tone,
        )}
      >
        {children}
      </div>
    </article>
  );
}

const BUBBLE = 'max-w-[85%] rounded-lg border-2 border-ink px-3.5 py-2 text-[0.9375rem]';

export async function PrivatePlaces() {
  const t = await getTranslations('landing.private');
  const chat = await getTranslations('landing.hero.companion');
  return (
    <section id="private" aria-labelledby="private-h" className="scroll-mt-header py-20 sm:py-28">
      <div className={`${WRAP} grid gap-12`}>
        <div className="grid gap-3">
          <Title id="private-h">{t('title')}</Title>
          <p className="font-hand text-2xl text-link">{t('muted')}</p>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <Place title={t('diary.title')} body={t('diary.body')} tone="bg-sun">
            <span className="flex items-center justify-between gap-3">
              <b>{t('diary.app')}</b>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                <LockIcon className="size-3.5" />
                {t('diary.locked')}
              </span>
            </span>
            <span className="flex gap-2">
              {MOOD.map((m, i) => (
                <i
                  key={m}
                  className={cn(
                    'size-8 rounded-full border-2 border-ink',
                    m,
                    i === 2 && 'ring-4 ring-ink/30',
                  )}
                />
              ))}
            </span>
            <span className="rounded-sm bg-paper/80 p-3 text-[0.9375rem]">{t('diary.entry')}</span>
          </Place>
          <Place title={t('companion.title')} body={t('companion.body')} tone="bg-teal">
            <b>{t('companion.app')}</b>
            <span lang="bn" className={cn(BUBBLE, 'bg-paper')}>
              {chat('q')}
            </span>
            <span lang="bn" className={cn(BUBBLE, 'justify-self-end bg-ink text-paper')}>
              {chat('a')}
            </span>
          </Place>
          <Place title={t('mood.title')} body={t('mood.body')} tone="bg-paper">
            <span className="flex items-center justify-between gap-3">
              <b>{t('mood.app')}</b>
              <span className="text-sm font-bold">{t('mood.themes')}</span>
            </span>
            <span className="grid max-w-[16rem] grid-cols-7 gap-1.5">
              {Array.from({ length: 28 }, (_, i) => (
                <i key={i} className={cn('aspect-square rounded-sm', MOOD[(i * 7 + 3) % 5])} />
              ))}
            </span>
          </Place>
          <Place title={t('support.title')} body={t('support.body')} tone="bg-pink">
            <span className="flex items-center justify-between gap-3">
              <b>{t('support.app')}</b>
              <span className="rounded-sm bg-ink px-2 py-0.5 text-xs font-bold text-pink">
                {t('support.status')}
              </span>
            </span>
            <span className={cn(BUBBLE, 'justify-self-end bg-ink text-paper')}>
              {t('support.me')}
            </span>
            <span className={cn(BUBBLE, 'bg-paper')}>{t('support.them')}</span>
          </Place>
        </div>
      </div>
    </section>
  );
}
