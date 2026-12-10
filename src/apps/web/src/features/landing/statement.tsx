import { getTranslations } from 'next-intl/server';

export async function Statement() {
  const t = await getTranslations('landing.promise');
  return (
    <section
      className="section statement"
      id="promise"
      data-moment="word-highlight"
      aria-label={t('label')}
    >
      <div className="wrap">
        <p className="t-label">{t('label')}</p>
        <p className="mo-wh__text">
          {t('before')} <strong>{t('strong')}</strong>
          {t('after') === '।' ? t('after') : ` ${t('after')}`}
        </p>
      </div>
    </section>
  );
}
