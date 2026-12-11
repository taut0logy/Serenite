import { PlusIcon } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { LINK, Title, WRAP, localePath } from './paths';

const ITEMS = ['1', '3', '4', '5', '6'] as const;

export async function Faq() {
  const t = await getTranslations('landing.faq');
  const locale = await getLocale();
  return (
    <section id="faq" aria-labelledby="faq-h" className="scroll-mt-header py-20 sm:py-28">
      <div className={`${WRAP} grid gap-10 lg:grid-cols-[1fr_1.4fr]`}>
        <div className="grid content-start justify-items-start gap-4">
          <Title id="faq-h">{t('title')}</Title>
          <p className="text-lg text-muted-foreground">{t('body')}</p>
          <a className={LINK} href={localePath(locale, '/support')}>
            {t('link')}
          </a>
        </div>
        <div className="grid gap-3">
          {ITEMS.map((n) => (
            <details
              key={n}
              className="group rounded-lg border-2 border-foreground bg-card transition-shadow open:shadow-[6px_6px_0_var(--color-teal)]"
            >
              <summary className="flex min-h-touch cursor-pointer list-none items-center gap-4 px-5 py-4 outline-none focus-visible:focus-ring [&::-webkit-details-marker]:hidden">
                <h3 className="flex-1 text-lg font-bold">{t(`q${n}`)}</h3>
                <PlusIcon
                  aria-hidden
                  className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-45"
                />
              </summary>
              <p className="px-5 pb-5 text-muted-foreground">{t(`a${n}`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
