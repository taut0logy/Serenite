import { getLocale, getTranslations } from 'next-intl/server';
import { ARROW, localePath } from './paths';

export async function Closing() {
  const t = await getTranslations('landing.closing');
  const nav = await getTranslations('landing.nav');
  const locale = await getLocale();
  const to = (path: string) => localePath(locale, path);
  return (
    <footer className="footer closing" id="contact" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta close--type">
          <div className="section-head">
            <h2 id="close-h">{t('title')}</h2>
            <p className="t-small muted">{t('note')}</p>
          </div>
          <a className="btn btn--primary btn--xl btn--wide" href={to('/sign-up?next=/assessment')}>
            {nav('cta')}
            {ARROW}
          </a>
        </div>
        <div className="closing__links">
          <div className="grid">
            <div className="span-4 stack-5">
              <a className="nav__logo" href="#top">
                <span className="mark mark--initial" aria-hidden="true">
                  S
                </span>
                Serenite
              </a>
              <p className="footer__lede">{t('lede')}</p>
            </div>
            <div className="span-2 footer__col">
              <h3>{t('product')}</h3>
              <ul>
                {(['matching', 'sessions', 'private', 'safety'] as const).map((id) => (
                  <li key={id}>
                    <a href={`#${id}`}>{nav(id)}</a>
                  </li>
                ))}
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>{t('account')}</h3>
              <ul>
                <li>
                  <a href={to('/sign-in')}>{nav('signIn')}</a>
                </li>
                <li>
                  <a href={to('/sign-up')}>{t('signUp')}</a>
                </li>
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>{t('help')}</h3>
              <ul>
                <li>
                  <a href={to('/help')}>{nav('help')}</a>
                </li>
                <li>
                  <a href="#faq">{nav('faq')}</a>
                </li>
              </ul>
            </div>
            <div className="span-2 footer__col">
              <h3>{t('language')}</h3>
              <ul>
                <li>
                  <a href={localePath('en', '/')} hrefLang="en" lang="en">
                    {t('english')}
                  </a>
                </li>
                <li>
                  <a href={localePath('bn', '/')} hrefLang="bn" lang="bn">
                    {t('bangla')}
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="footer__legal">
            <span>{t('year')}</span>
            <a className="credits" href={to('/credits')}>
              {t('credits')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
