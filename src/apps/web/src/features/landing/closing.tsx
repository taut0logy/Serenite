import { ArrowRightIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';
import { BTN, WRAP, localePath } from './paths';

const FOOT =
  'inline-flex min-h-touch items-center hover:text-sun hover:underline underline-offset-4';

export async function Closing() {
  const t = await getTranslations('landing.closing');
  const nav = await getTranslations('landing.nav');
  const locale = await getLocale();
  const to = (path: string) => localePath(locale, path);
  const cols = [
    [
      t('product'),
      (['matching', 'sessions', 'private', 'safety'] as const).map((id) => [nav(id), `#${id}`]),
    ],
    [
      t('account'),
      [
        [nav('signIn'), to('/sign-in')],
        [t('signUp'), to('/sign-up')],
      ],
    ],
    [
      t('help'),
      [
        [nav('help'), to('/help')],
        [nav('faq'), '#faq'],
      ],
    ],
  ] as const;
  return (
    <footer aria-labelledby="close-h">
      <div className="halftone border-y-2 border-ink bg-pink py-20 text-ink sm:py-24">
        <div className={`${WRAP} grid items-end gap-8 lg:grid-cols-[1.4fr_1fr]`}>
          <div className="grid gap-3">
            <h2
              id="close-h"
              className="font-display text-[clamp(2.2rem,6vw,4.4rem)] leading-[0.95] font-black tracking-[-0.03em] uppercase [font-stretch:122%] [overflow-wrap:anywhere] [&:lang(bn)]:leading-tight [&:lang(bn)]:normal-case"
            >
              {t('title')}
            </h2>
            <p className="text-lg font-semibold">{t('note')}</p>
          </div>
          <a
            className={cn(
              BTN,
              'min-h-16 justify-self-start border-ink bg-ink px-8 text-lg text-paper shadow-[6px_6px_0_var(--color-paper)] hover:shadow-[8px_8px_0_var(--color-paper)] lg:justify-self-end',
            )}
            href={to('/sign-up?next=/assessment')}
          >
            {nav('cta')}
            <ArrowRightIcon aria-hidden className="size-5" />
          </a>
        </div>
      </div>
      <div className="bg-ink py-14 text-paper">
        <div className={`${WRAP} grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)]`}>
          <div className="grid content-start gap-3">
            <a
              href="#top"
              className="flex min-h-touch items-center gap-2.5 font-display text-xl font-extrabold uppercase [font-stretch:118%]"
            >
              <span
                aria-hidden
                className="grid size-8 -rotate-3 place-items-center rounded-sm border-2 border-paper bg-pink text-lg font-black text-ink"
              >
                S
              </span>
              Serenite
            </a>
            <p className="max-w-[30ch] text-paper/80">{t('lede')}</p>
          </div>
          {cols.map(([head, links]) => (
            <div key={head} className="grid content-start gap-1">
              <h3 className="font-hand text-lg text-sun">{head}</h3>
              <ul>
                {links.map(([label, href]) => (
                  <li key={href}>
                    <a className={FOOT} href={href}>
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="grid content-start gap-1">
            <h3 className="font-hand text-lg text-sun">{t('language')}</h3>
            <ul>
              {(['en', 'bn'] as const).map((l) => (
                <li key={l}>
                  <a className={FOOT} href={localePath(l, '/')} hrefLang={l} lang={l}>
                    {t(l === 'en' ? 'english' : 'bangla')}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div
          className={`${WRAP} mt-10 flex flex-wrap justify-between gap-4 border-t border-paper/20 pt-6 text-sm text-paper/75`}
        >
          <span>{t('year')}</span>
          <a className={FOOT} href={to('/credits')}>
            {t('credits')}
          </a>
        </div>
      </div>
    </footer>
  );
}
