import { getLocale, getTranslations } from 'next-intl/server';
import { BTN_GHOST, BTN_PRIMARY, WRAP, img, localePath } from './paths';

const CARD = 'absolute rounded-lg border-2 border-ink text-ink animate-pop';

export async function Hero() {
  const t = await getTranslations('landing.hero');
  const nav = await getTranslations('landing.nav');
  const locale = await getLocale();
  return (
    <section aria-labelledby="hero-h" className="relative overflow-hidden">
      <i
        aria-hidden
        className="pointer-events-none absolute top-24 -right-24 size-[26rem] rounded-full bg-[radial-gradient(var(--color-sun)_4px,transparent_4.5px)] bg-size-[14px_14px] opacity-70"
      />
      <i
        aria-hidden
        className="pointer-events-none absolute bottom-0 -left-40 size-72 rounded-full bg-[radial-gradient(var(--color-pink)_3px,transparent_3.5px)] bg-size-[10px_10px] opacity-50"
      />
      <div
        className={`${WRAP} relative grid items-center gap-12 py-10 lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:py-14`}
      >
        <div className="grid content-center justify-items-start gap-6">
          <p className="rounded-sm border-2 border-ink bg-teal px-3 py-1 text-sm font-extrabold tracking-wide text-ink uppercase [font-stretch:120%] [&:lang(bn)]:normal-case">
            {t('kicker')}
          </p>
          <h1
            id="hero-h"
            className="riso-print animate-misreg font-display text-[clamp(2.4rem,7.4vw,4.5rem)] leading-[0.92] font-black tracking-[-0.035em] uppercase [font-stretch:125%] [overflow-wrap:anywhere] [&:lang(bn)]:text-[clamp(2.2rem,7vw,4.4rem)] [&:lang(bn)]:leading-[1.15] [&:lang(bn)]:tracking-normal [&:lang(bn)]:normal-case"
          >
            <span className="block">{t('line1')}</span>
            <span className="block">{t('line2')}</span>
          </h1>
          <p className="max-w-[34ch] text-lg sm:text-xl">{t('lead')}</p>
          <div className="flex flex-wrap gap-4">
            <a className={BTN_PRIMARY} href={localePath(locale, '/sign-up?next=/assessment')}>
              {nav('cta')}
            </a>
            <a className={BTN_GHOST} href="#matching">
              {t('see')}
            </a>
          </div>
          <p className="text-sm text-muted-foreground">{t('note')}</p>
        </div>
        <div
          role="img"
          aria-label={t('stage')}
          className="relative mx-auto h-[44rem] w-full max-w-[38rem] sm:h-[35rem]"
        >
          <div className="absolute top-12 right-0 h-[74%] w-[66%] overflow-hidden rounded-lg bg-teal">
            <img
              {...img('f195751909', [500, 960, 1280])}
              sizes="(max-width: 1023px) 70vw, 30vw"
              alt=""
              className="size-full object-cover object-[60%_50%] mix-blend-multiply contrast-125 grayscale dark:opacity-85 dark:mix-blend-luminosity"
            />
          </div>
          <div
            className={`${CARD} top-14 left-0 grid sm:top-2 w-[min(20.5rem,80%)] gap-2 bg-sun p-5 riso-shadow`}
          >
            <span className="text-sm font-bold opacity-75">{t('question.label')}</span>
            <p className="font-display text-lg leading-snug font-bold sm:text-xl">
              {t('question.text')}
            </p>
            {(['a', 'b', 'c'] as const).map((k) => (
              <span
                key={k}
                className={`rounded-sm border-2 border-ink px-3 py-2 text-[0.9375rem] font-medium ${k === 'b' ? 'animate-pick [animation-delay:1.1s]' : ''}`}
              >
                {t(`question.${k}`)}
              </span>
            ))}
          </div>
          <div
            className={`${CARD} bottom-16 left-[4%] grid sm:bottom-3 w-[min(18rem,72%)] gap-2 bg-pink p-5 shadow-[6px_6px_0_var(--color-ink)] [animation-delay:1.8s] dark:shadow-[6px_6px_0_var(--color-paper)]`}
          >
            <span className="text-sm font-bold">{t('match.label')}</span>
            <strong className="font-display text-2xl leading-tight font-black [font-stretch:115%]">
              {t('match.name')}
            </strong>
            <span className="text-[0.9375rem]">{t('match.when')}</span>
            <span className="flex flex-wrap gap-1.5">
              {(['t1', 't2'] as const).map((k) => (
                <span
                  key={k}
                  className="rounded-sm bg-ink px-2.5 py-0.5 text-sm font-bold text-pink"
                >
                  {t(`match.${k}`)}
                </span>
              ))}
            </span>
          </div>
          <div
            className={`${CARD} top-0 right-3 flex items-center gap-2.5 bg-ink px-4 py-3 font-bold text-paper [animation-delay:2.6s] dark:border-paper`}
          >
            <span className="size-2.5 rounded-full bg-pink" />
            {t('live')}
          </div>
          <p className="absolute right-0 bottom-0 sm:top-[81%] sm:bottom-auto max-w-[12rem] -rotate-6 animate-pop text-right font-hand text-2xl leading-tight font-bold text-link [animation-delay:3.3s] sm:max-w-[14rem] sm:text-[1.7rem]">
            {t('scribble')}
          </p>
        </div>
      </div>
    </section>
  );
}
