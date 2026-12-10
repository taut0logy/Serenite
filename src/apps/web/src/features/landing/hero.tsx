import { getLocale, getTranslations } from 'next-intl/server';
import type * as React from 'react';
import { img, localePath } from './paths';

const at = (left: number, top: number, width: number, height?: number): React.CSSProperties => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  ...(height !== undefined && { height: `${height}%` }),
});

function Photo({ id, sizes, pos }: { id: string; sizes: number[]; pos: string }) {
  return (
    <img
      {...img(id, sizes)}
      sizes="(max-width: 639px) 90vw, 33vw"
      alt=""
      style={{ objectPosition: pos }}
      data-source="stand-in"
      data-subject="students in Bangladesh"
    />
  );
}

export async function Hero() {
  const t = await getTranslations('landing.hero');
  const locale = await getLocale();
  return (
    <section className="hero hero--triptych" data-enter aria-labelledby="hero-h">
      <div className="wrap">
        <div className="hero-text grid hero__grid">
          <div className="span-3">
            <h1 id="hero-h">{t('title')}</h1>
            <p className="hero__lead">{t('lead')}</p>
          </div>
          <div className="ly-collage span-6 start-4" role="img" aria-label={t('collage')}>
            <div className="ly-collage__set is-on">
              <div className="ly-piece" style={at(40, 36, 56, 60)}>
                <Photo id="f195751909" sizes={[500, 960, 1280]} pos="60% 50%" />
              </div>
              <div className="ly-piece pc-q" style={at(4, 6, 50)}>
                <span className="lbl">{t('question.label')}</span>
                <p className="q">{t('question.text')}</p>
                {(['a', 'b', 'c', 'd'] as const).map((k) => (
                  <span key={k} className={k === 'b' ? 'opt is-on' : 'opt'}>
                    {t(`question.${k}`)}
                  </span>
                ))}
              </div>
              <div className="ly-piece pc-match" style={at(56, 8, 40)}>
                <span className="lbl">{t('match.label')}</span>
                <strong>{t('match.name')}</strong>
                <span className="meta">{t('match.when')}</span>
                <span className="why">{t('match.why')}</span>
                <span className="tags">
                  <i>{t('match.t1')}</i>
                  <i>{t('match.t2')}</i>
                </span>
              </div>
            </div>
            <div className="ly-collage__set" aria-hidden="true">
              <div className="ly-piece" style={at(38, 4, 58, 56)}>
                <Photo id="f64807339" sizes={[500, 960, 0]} pos="40% 40%" />
              </div>
              <div className="ly-piece pc-room" style={at(4, 44, 50, 52)}>
                <span className="lbl">{t('room.label')}</span>
                <div className="tiles">
                  <i>R</i>
                  <i>S</i>
                  <i>A</i>
                  <i className="me">{t('room.you')}</i>
                </div>
              </div>
              <div className="ly-piece pc-join" style={at(58, 66, 38)}>
                <span className="meta">{t('room.host')}</span>
                <span className="go">{t('room.join')}</span>
                <span className="meta">{t('room.opens')}</span>
              </div>
            </div>
            <div className="ly-collage__set" aria-hidden="true">
              <div className="ly-piece" style={at(48, 6, 48, 46)}>
                <img
                  src="/assets/img/photo-f164546539-960.jpg"
                  srcSet="/assets/img/photo-f164546539-500.jpg 500w, /assets/img/photo-f164546539-960.jpg 960w"
                  sizes="(max-width: 639px) 90vw, 33vw"
                  alt=""
                  style={{ objectPosition: '50% 60%' }}
                  data-source="stand-in"
                  data-subject="a university campus in Dhaka"
                />
              </div>
              <div className="ly-piece pc-diary" style={at(4, 10, 46)}>
                <span className="lbl">{t('diary.label')}</span>
                <strong>{t('diary.mood')}</strong>
                <span className="moods">
                  {[1, 2, 3, 4, 5].map((m) => (
                    <i key={m} className={m === 4 ? `m${m} is-on` : `m${m}`} />
                  ))}
                </span>
                <span className="ends">
                  <small>{t('diary.low')}</small>
                  <small>{t('diary.good')}</small>
                </span>
                <p>{t('diary.entry')}</p>
              </div>
              <div className="ly-piece pc-chat" style={at(44, 58, 52, 38)}>
                <span className="lbl">{t('companion.label')}</span>
                <span className="b them" lang="bn">
                  {t('companion.q')}
                </span>
                <span className="b me" lang="bn">
                  {t('companion.a')}
                </span>
              </div>
            </div>
          </div>
          <div className="span-3 start-10 hero__cta">
            <a className="btn btn--primary" href={localePath(locale, '/sign-up?next=/assessment')}>
              {(await getTranslations('landing.nav'))('cta')}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
