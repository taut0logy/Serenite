import { ClockIcon, UserRoundIcon, UsersIcon, VideoIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';
import { LINK, Title, WRAP } from './paths';

const GROUPS = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10'] as const;
const STATE: Record<(typeof GROUPS)[number], 'fits' | 'open' | 'full'> = {
  g1: 'fits',
  g2: 'fits',
  g3: 'fits',
  g4: 'open',
  g5: 'full',
  g6: 'open',
  g7: 'open',
  g8: 'open',
  g9: 'full',
  g10: 'open',
};
const CHIP = {
  fits: 'bg-pink text-ink',
  open: 'bg-teal text-ink',
  full: 'bg-muted text-muted-foreground',
};

function Chip({ state, label }: { state: keyof typeof CHIP; label: string }) {
  return (
    <span className={cn('rounded-sm px-2 py-0.5 text-xs font-extrabold', CHIP[state])}>
      {label}
    </span>
  );
}

export async function Matching() {
  const t = await getTranslations('landing.matching');
  const match = await getTranslations('landing.hero.match');
  const facts = [
    [ClockIcon, t('when')],
    [VideoIcon, t('where')],
    [UserRoundIcon, t('with')],
    [UsersIcon, t('places')],
  ] as const;
  return (
    <section id="matching" aria-labelledby="matching-h" className="scroll-mt-header py-20 sm:py-28">
      <div className={`${WRAP} grid gap-12`}>
        <div className="grid items-end gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Title id="matching-h">{t('title')}</Title>
          <div className="grid justify-items-start gap-3">
            <p className="text-lg text-muted-foreground">{t('body')}</p>
            <a className={LINK} href="#private">
              {t('link')}
            </a>
          </div>
        </div>
        <div
          role="img"
          aria-label={t('window')}
          className="grid overflow-hidden rounded-lg border-2 border-foreground bg-card shadow-[10px_10px_0_var(--color-teal)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
        >
          <div className="border-b-2 border-foreground md:border-r-2 md:border-b-0">
            <div className="flex items-center gap-3 border-b-2 border-foreground px-5 py-3">
              <span className="size-3 rounded-full bg-pink" />
              <b className="font-display">{t('app')}</b>
              <span className="text-sm text-muted-foreground">{t('list')}</span>
            </div>
            <ul className="divide-y divide-border [&>li:nth-child(n+6)]:hidden md:[&>li:nth-child(n+6)]:flex">
              {GROUPS.map((g, i) => (
                <li
                  key={g}
                  className={cn(
                    'flex items-center gap-3 px-5 py-3 text-[0.9375rem]',
                    i === 0 && 'bg-sun font-bold text-ink',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{t(`groups.${g}`)}</span>
                  <span
                    className={cn('hidden text-sm sm:inline', i !== 0 && 'text-muted-foreground')}
                  >
                    {t(`times.${g}`)}
                  </span>
                  <Chip state={STATE[g]} label={t(STATE[g])} />
                </li>
              ))}
            </ul>
          </div>
          <div className="halftone grid content-start justify-items-start gap-5 p-6 sm:p-8">
            <Chip state="fits" label={t('fits')} />
            <b className="font-display text-3xl leading-none font-black uppercase [font-stretch:118%] [&:lang(bn)]:leading-tight [&:lang(bn)]:normal-case">
              {t('groups.g1')}
            </b>
            <p className="max-w-[44ch] text-muted-foreground">{t('about')}</p>
            <dl className="grid gap-2.5 sm:grid-cols-2">
              {facts.map(([Icon, text]) => (
                <div key={text} className="flex items-center gap-2.5">
                  <dt>
                    <Icon aria-hidden className="size-4" />
                  </dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-2">
              <span className="font-hand text-xl text-link">{t('whyTitle')}</span>
              <span className="flex flex-wrap gap-1.5">
                {[match('t1'), match('t2'), t('t3')].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-sm border-2 border-foreground px-2.5 py-0.5 text-sm font-bold"
                  >
                    {tag}
                  </span>
                ))}
              </span>
            </div>
            <span className="flex flex-wrap items-center gap-4">
              <span className="rounded-lg border-2 border-foreground bg-foreground px-5 py-2.5 font-bold text-background riso-shadow">
                {t('join')}
              </span>
              <span className="font-semibold text-muted-foreground underline underline-offset-4">
                {t('later')}
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
