import { CRISIS_RESOURCES } from '@serenite/crisis';
import { getLocale, getTranslations } from 'next-intl/server';
import type * as React from 'react';
import { FALLBACK_IDS } from '@/features/crisis/crisis-source';
import { localePath } from './paths';

const SLOT = {
  '--fit-max': '440px',
  '--ax': 'max(24px, 50% - 220px)',
  '--ay': '56px',
  '--ay-sm': '24px',
} as React.CSSProperties;

export async function Safety() {
  const t = await getTranslations('landing.safety');
  const names = await getTranslations('assessment.crisis.fallback');
  const locale = await getLocale();
  return (
    <section className="section" id="safety" aria-labelledby="safety-h">
      <div className="wrap">
        <div className="grid sx-split">
          <div className="span-5 stack-6">
            <h2 id="safety-h">{t('title')}</h2>
            <p className="t-lead">{t('body')}</p>
            <ul className="sx-facts">
              <li>{t('f1')}</li>
              <li>{t('f2')}</li>
              <li>{t('f3')}</li>
            </ul>
            <a className="link" href={localePath(locale, '/help')}>
              {t('link')}
            </a>
          </div>
          <div className="frame frame--split span-6 start-7 sx-frame">
            <div className="stage stage--fade-b">
              <div className="at-rise fit" style={SLOT}>
                <div className="ui sx-mock sx-crisis" role="img" aria-label={t('panel')}>
                  <b className="sx-title">{t('heading')}</b>
                  <span className="sx-note">{t('note')}</span>
                  {FALLBACK_IDS.map((id) => (
                    <span key={id} className="sx-res">
                      <b>{names(`${id}.name`)}</b>
                      <small>{names(`${id}.hours`)}</small>
                      <span className="sx-call">
                        {CRISIS_RESOURCES.find((r) => r.id === id)?.number}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
