import { getTranslations } from 'next-intl/server';
import type * as React from 'react';

const SLOT = {
  '--fit-max': '420px',
  '--ax': 'max(24px, 50% - 210px)',
  '--ay': '48px',
  '--ay-sm': '20px',
} as React.CSSProperties;

function Card({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <article className="card card--row card--open span-6">
      <h3>{title}</h3>
      <p>{body}</p>
      <div className="panel">
        <div className="stage stage--fade-b">
          <div className="at-rise fit" style={SLOT}>
            <div className="ui sx-mock" aria-hidden="true">
              {children}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export async function PrivatePlaces() {
  const t = await getTranslations('landing.private');
  return (
    <section className="section g2" id="private" aria-labelledby="private-h">
      <div className="wrap">
        <div className="group">
          <div className="section-head">
            <h2 id="private-h">
              {t('title')} <span className="muted">{t('muted')}</span>
            </h2>
          </div>
          <div className="grid">
            <Card title={t('diary.title')} body={t('diary.body')}>
              <span className="sx-head">
                <b>{t('diary.app')}</b>
                <span className="sx-lock">{t('diary.locked')}</span>
              </span>
              <span className="sx-moods">
                {[1, 2, 3, 4, 5].map((m) => (
                  <i key={m} className={m === 3 ? `m${m} is-on` : `m${m}`} />
                ))}
              </span>
              <span className="sx-text">{t('diary.entry')}</span>
              <span className="sx-lines" />
            </Card>
            <Card title={t('companion.title')} body={t('companion.body')}>
              <span className="sx-head">
                <b>{t('companion.app')}</b>
              </span>
              <span className="sx-b them" lang="bn">
                {(await getTranslations('landing.hero.companion'))('q')}
              </span>
              <span className="sx-b me" lang="bn">
                {(await getTranslations('landing.hero.companion'))('a')}
              </span>
              <span className="sx-typing">
                <i />
                <i />
                <i />
              </span>
            </Card>
          </div>
        </div>
        <div className="grid">
          <Card title={t('mood.title')} body={t('mood.body')}>
            <span className="sx-head">
              <b>{t('mood.app')}</b>
              <span>{t('mood.themes')}</span>
            </span>
            <span className="sx-cal">
              {Array.from({ length: 35 }, (_, i) => (
                <i key={i} className={`m${((i * 7 + 3) % 5) + 1}`} />
              ))}
            </span>
          </Card>
          <Card title={t('support.title')} body={t('support.body')}>
            <span className="sx-head">
              <b>{t('support.app')}</b>
              <span className="sx-live">{t('support.status')}</span>
            </span>
            <span className="sx-b me">{t('support.me')}</span>
            <span className="sx-b them">{t('support.them')}</span>
          </Card>
        </div>
      </div>
    </section>
  );
}
