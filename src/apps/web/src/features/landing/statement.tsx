import { getTranslations } from 'next-intl/server';
import { WRAP } from './paths';

export async function Statement() {
  const t = await getTranslations('landing.promise');
  return (
    <section
      id="promise"
      aria-label={t('label')}
      className="relative overflow-hidden bg-band py-20 text-band-foreground sm:py-28"
    >
      <i
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 size-80 rounded-full bg-[radial-gradient(var(--color-pink)_3px,transparent_3.5px)] bg-size-[11px_11px] opacity-60"
      />
      <div className={`${WRAP} relative grid gap-6`}>
        <p className="-rotate-2 font-hand text-2xl">{t('label')}</p>
        <p className="max-w-[34ch] font-display text-[clamp(1.6rem,3.6vw,2.9rem)] leading-[1.15] font-bold [font-stretch:110%]">
          {t('before')}{' '}
          <strong className="bg-sun px-1.5 font-black text-ink [box-decoration-break:clone]">
            {t('strong')}
          </strong>
          {t('after') === '।' ? t('after') : ` ${t('after')}`}
        </p>
      </div>
    </section>
  );
}
