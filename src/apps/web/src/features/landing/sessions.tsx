import { getTranslations } from 'next-intl/server';
import { img } from './paths';

export async function Sessions() {
  const t = await getTranslations('landing.sessions');
  return (
    <section className="section" id="sessions" aria-labelledby="sessions-h">
      <div className="wrap">
        <div className="grid sx-split">
          <div className="span-5 stack-6">
            <h2 id="sessions-h">{t('title')}</h2>
            <p className="t-lead">{t('body')}</p>
            <ul className="sx-facts">
              <li>{t('f1')}</li>
              <li>{t('f2')}</li>
              <li>{t('f3')}</li>
            </ul>
            <a className="link" href="#safety">
              {t('link')}
            </a>
          </div>
          <div className="frame frame--split frame--photo span-6 start-7">
            <img
              className="frame__img"
              {...img('f158622593', [500, 960, 0])}
              sizes="(max-width: 639px) 180vw, (max-width: 1023px) 100vw, 90vw"
              alt={t('photo')}
              loading="lazy"
              data-source="stand-in"
              data-subject="a peer group in Dhaka"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
