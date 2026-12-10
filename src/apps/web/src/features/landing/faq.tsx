import { getLocale, getTranslations } from 'next-intl/server';
import { localePath } from './paths';

const ITEMS = ['1', '3', '4', '5', '6'] as const;

export async function Faq() {
  const t = await getTranslations('landing.faq');
  const locale = await getLocale();
  return (
    <section className="section" id="faq" aria-labelledby="faq-h">
      <div className="wrap">
        <div className="grid">
          <div className="span-5 stack-5">
            <h2 id="faq-h">{t('title')}</h2>
            <p className="muted">{t('body')}</p>
            <a className="link" href={localePath(locale, '/support')}>
              {t('link')}
            </a>
          </div>
          <div className="faq span-6 start-7">
            {ITEMS.map((n) => (
              <div key={n} className="faq__item">
                <h3>{t(`q${n}`)}</h3>
                <p>{t(`a${n}`)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
