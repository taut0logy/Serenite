import { getTranslations } from 'next-intl/server';
import { Facts, LINK, Title, WRAP, img } from './paths';

export async function Sessions() {
  const t = await getTranslations('landing.sessions');
  return (
    <section
      id="sessions"
      aria-labelledby="sessions-h"
      className="scroll-mt-header border-y-2 border-foreground bg-secondary py-20 sm:py-28"
    >
      <div className={`${WRAP} grid items-center gap-12 lg:grid-cols-2`}>
        <div className="grid justify-items-start gap-6">
          <Title id="sessions-h">{t('title')}</Title>
          <p className="max-w-[46ch] text-lg">{t('body')}</p>
          <Facts items={[t('f1'), t('f2'), t('f3')]} />
          <a className={LINK} href="#safety">
            {t('link')}
          </a>
        </div>
        <div className="group overflow-hidden rounded-lg border-2 border-foreground shadow-[10px_10px_0_var(--color-pink)]">
          <img
            {...img('f158622593', [500, 960, 0])}
            sizes="(max-width: 1023px) 92vw, 45vw"
            alt={t('photo')}
            loading="lazy"
            className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>
      </div>
    </section>
  );
}
