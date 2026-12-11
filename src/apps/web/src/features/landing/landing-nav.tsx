import { MenuIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';
import { BTN_PRIMARY, WRAP, localePath } from './paths';
import { ThemeToggle } from './theme-toggle';

const LINKS = ['matching', 'sessions', 'private', 'safety'] as const;
const ITEM =
  'inline-flex min-h-touch items-center rounded-lg px-3 font-semibold outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:focus-ring';

export async function LandingNav() {
  const t = await getTranslations('landing.nav');
  const locale = await getLocale();
  const other = locale === 'en' ? 'bn' : 'en';
  const help = (
    <a className={cn(ITEM, 'text-destructive')} href={localePath(locale, '/help')}>
      {t('help')}
    </a>
  );
  const lang = (
    <a
      className={ITEM}
      href={localePath(other, '/')}
      hrefLang={other}
      lang={other}
      aria-label={t('languageLabel')}
    >
      {t('language')}
    </a>
  );
  return (
    <header className="sticky top-0 z-40 border-b-2 border-foreground bg-background">
      <a
        href="#top"
        className="absolute top-2 left-2 z-50 -translate-y-20 rounded-lg bg-foreground px-4 py-2 text-background focus:translate-y-0"
      >
        {t('skip')}
      </a>
      <div className={`${WRAP} flex min-h-header items-center gap-2`}>
        <a
          href="#top"
          className="group mr-4 flex min-h-touch items-center gap-2.5 font-display text-xl font-extrabold uppercase [font-stretch:118%]"
        >
          <span
            aria-hidden
            className="grid size-8 -rotate-3 place-items-center rounded-sm border-2 border-ink bg-pink text-lg font-black text-ink transition-transform group-hover:rotate-3"
          >
            S
          </span>
          Serenite
        </a>
        <nav aria-label={t('label')} className="hidden items-center gap-1 xl:flex">
          {LINKS.map((id) => (
            <a key={id} className={ITEM} href={`#${id}`}>
              {t(id)}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <span className="hidden items-center gap-1 lg:flex">
            {help}
            {lang}
          </span>
          <ThemeToggle toDark={t('toDark')} toLight={t('toLight')} />
          <a className={cn(ITEM, 'hidden sm:inline-flex')} href={localePath(locale, '/sign-in')}>
            {t('signIn')}
          </a>
          <a
            className={cn(BTN_PRIMARY, 'hidden min-h-11 px-4 text-[0.9375rem] sm:inline-flex')}
            href={localePath(locale, '/sign-up?next=/assessment')}
          >
            {t('cta')}
          </a>
          <details className="group relative xl:hidden">
            <summary
              aria-label={t('menu')}
              className="grid size-touch cursor-pointer list-none place-items-center rounded-lg border-2 border-foreground outline-none group-open:bg-sun group-open:text-ink focus-visible:focus-ring [&::-webkit-details-marker]:hidden"
            >
              <MenuIcon aria-hidden className="size-5" />
            </summary>
            <nav
              aria-label={t('more')}
              className="absolute top-[calc(100%+0.75rem)] right-0 grid w-[min(18rem,calc(100vw-2.5rem))] gap-1 rounded-lg border-2 border-foreground bg-popover p-2 shadow-[6px_6px_0_var(--shadow-ink)]"
            >
              {LINKS.map((id) => (
                <a key={id} className={ITEM} href={`#${id}`}>
                  {t(id)}
                </a>
              ))}
              <hr className="my-1 border-border" />
              {help}
              {lang}
              <a className={cn(ITEM, 'sm:hidden')} href={localePath(locale, '/sign-in')}>
                {t('signIn')}
              </a>
              <a
                className={cn(BTN_PRIMARY, 'mt-1 sm:hidden')}
                href={localePath(locale, '/sign-up?next=/assessment')}
              >
                {t('cta')}
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
