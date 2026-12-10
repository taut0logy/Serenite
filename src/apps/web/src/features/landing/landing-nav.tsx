import { getLocale, getTranslations } from 'next-intl/server';
import { localePath } from './paths';
import { ThemeToggle } from './theme-toggle';

const LINKS = ['matching', 'sessions', 'private', 'safety'] as const;

export async function LandingNav() {
  const t = await getTranslations('landing.nav');
  const locale = await getLocale();
  const other = locale === 'en' ? 'bn' : 'en';
  return (
    <header className="nav nav--centre">
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">
          {t('skip')}
        </a>
        <a className="nav__logo" href="#top">
          <span className="mark mark--initial" aria-hidden="true">
            S
          </span>
          Serenite
        </a>
        <nav className="nav__links" aria-label={t('label')}>
          {LINKS.map((id) => (
            <div key={id} className="nav__item">
              <a className="nav__link" href={`#${id}`}>
                {t(id)}
              </a>
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <a className="nav__link sx-help" href={localePath(locale, '/help')}>
            {t('help')}
          </a>
          <a
            className="nav__link sx-lang"
            href={localePath(other, '/')}
            hrefLang={other}
            lang={other}
            aria-label={t('languageLabel')}
          >
            {t('language')}
          </a>
          <ThemeToggle toDark={t('toDark')} toLight={t('toLight')} />
          <a className="nav__link" href={localePath(locale, '/sign-in')}>
            {t('signIn')}
          </a>
          <a className="btn btn--primary" href={localePath(locale, '/sign-up?next=/assessment')}>
            {t('cta')}
          </a>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label={t('menu')}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M2 5h14M2 13h14"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}
