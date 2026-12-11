import { ArrowRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type * as React from 'react';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

const PHOTO = '/assets/img/photo-f158622593';

export function NextStep({
  step,
  href,
  children,
}: {
  step: 'checkIn' | 'matches' | 'session';
  href?: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations('dashboard.next');
  return (
    <section
      aria-labelledby="next-title"
      className="grid overflow-hidden rounded-lg border-2 border-ink bg-band text-band-foreground shadow-[8px_8px_0_var(--color-pink)] md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] dark:border-paper"
    >
      <div className={cn('grid content-start gap-6 p-6 sm:p-10', !href && 'md:col-span-full')}>
        <p className="-rotate-2 justify-self-start font-hand text-xl">{t('label')}</p>
        <div className="grid max-w-xl gap-3">
          <h2 id="next-title" className="page-title">
            {t(`${step}.title`)}
          </h2>
          <p className="text-lg opacity-85">{t(`${step}.body`)}</p>
        </div>
        {children}
        {href && (
          <Button
            asChild
            size="lg"
            className="justify-self-start border-ink bg-paper text-ink shadow-[4px_4px_0_var(--color-ink)] hover:bg-sun hover:shadow-[6px_6px_0_var(--color-ink)]"
          >
            <Link href={href}>
              {t(`${step}.action`)}
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        )}
      </div>
      {href && (
        <div className="hidden border-l-2 border-ink bg-teal md:block dark:border-paper">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${PHOTO}-960.jpg`}
            srcSet={`${PHOTO}-500.jpg 500w, ${PHOTO}-960.jpg 960w`}
            sizes="(max-width: 767px) 0px, 20rem"
            alt=""
            className="size-full object-cover mix-blend-multiply contrast-125 grayscale"
          />
        </div>
      )}
    </section>
  );
}
