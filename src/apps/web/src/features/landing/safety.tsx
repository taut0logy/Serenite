import { CRISIS_RESOURCES } from '@serenite/crisis';
import { PhoneIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { FALLBACK_IDS } from '@/features/crisis/crisis-source';
import { Facts, LINK, Title, WRAP, localePath } from './paths';

export async function Safety() {
  const t = await getTranslations('landing.safety');
  const names = await getTranslations('assessment.crisis.fallback');
  const locale = await getLocale();
  return (
    <section id="safety" aria-labelledby="safety-h" className="scroll-mt-header py-20 sm:py-28">
      <div className={`${WRAP} grid items-center gap-12 lg:grid-cols-2`}>
        <div className="grid justify-items-start gap-6">
          <Title id="safety-h">{t('title')}</Title>
          <p className="max-w-[46ch] text-lg">{t('body')}</p>
          <Facts items={[t('f1'), t('f2'), t('f3')]} />
          <a className={LINK} href={localePath(locale, '/help')}>
            {t('link')}
          </a>
        </div>
        <div
          role="img"
          aria-label={t('panel')}
          className="grid gap-3 rounded-lg border-2 border-foreground bg-card p-6 shadow-[10px_10px_0_var(--color-sun)] sm:p-8"
        >
          <b className="font-display text-2xl font-black">{t('heading')}</b>
          <span className="text-muted-foreground">{t('note')}</span>
          {FALLBACK_IDS.map((id) => (
            <span
              key={id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-2 border-border p-4"
            >
              <span className="grid min-w-0 flex-1 gap-0.5">
                <b>{names(`${id}.name`)}</b>
                <small className="text-sm text-muted-foreground">{names(`${id}.hours`)}</small>
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 font-bold text-destructive-foreground">
                <PhoneIcon aria-hidden className="size-4" />
                {CRISIS_RESOURCES.find((r) => r.id === id)?.number}
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
