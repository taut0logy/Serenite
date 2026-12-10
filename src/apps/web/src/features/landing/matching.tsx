import { getTranslations } from 'next-intl/server';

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

export async function Matching() {
  const t = await getTranslations('landing.matching');
  return (
    <section className="section" id="matching" aria-labelledby="matching-h">
      <div className="wrap">
        <div className="grid">
          <h2 id="matching-h" className="span-5">
            {t('title')}
          </h2>
          <div className="span-6 start-7 stack-4">
            <p className="muted sx-intro">{t('body')}</p>
            <a className="link" href="#private">
              {t('link')}
            </a>
          </div>
        </div>
        <div className="ui app fill sx-app" role="img" aria-label={t('window')}>
          <div className="app__pane app__pane--list">
            <div className="sx-list">
              <div className="sx-bar">
                <span className="sx-dot" />
                <b>{t('app')}</b>
                <span>{t('list')}</span>
              </div>
              <ul>
                {GROUPS.map((g, i) => (
                  <li key={g} className={i === 0 ? 'is-on' : undefined}>
                    <span className="nm">{t(`groups.${g}`)}</span>
                    <span className="tm">{t(`times.${g}`)}</span>
                    <span className={`st st--${STATE[g]}`}>{t(STATE[g])}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="app__pane app__pane--open">
            <div className="sx-open">
              <span className="st st--fits">{t('fits')}</span>
              <b className="sx-name">{t('groups.g1')}</b>
              <span className="about">{t('about')}</span>
              <dl>
                <div>
                  <dt aria-hidden="true">◷</dt>
                  <dd>{t('when')}</dd>
                </div>
                <div>
                  <dt aria-hidden="true">▢</dt>
                  <dd>{t('where')}</dd>
                </div>
                <div>
                  <dt aria-hidden="true">◎</dt>
                  <dd>{t('with')}</dd>
                </div>
                <div>
                  <dt aria-hidden="true">◌</dt>
                  <dd>{t('places')}</dd>
                </div>
              </dl>
              <span className="why">{t('whyTitle')}</span>
              <span className="tags">
                <i>{(await getTranslations('landing.hero.match'))('t1')}</i>
                <i>{(await getTranslations('landing.hero.match'))('t2')}</i>
                <i>{t('t3')}</i>
              </span>
              <span className="acts">
                <span className="go">{t('join')}</span>
                <span className="no">{t('later')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
