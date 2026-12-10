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
      className="grid overflow-hidden rounded-3xl bg-band text-band-foreground md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]"
    >
      <div className={cn('grid content-start gap-6 p-6 sm:p-10', !href && 'md:col-span-full')}>
        <p className="text-sm font-medium opacity-80">{t('label')}</p>
        <div className="grid max-w-xl gap-3">
          <h2 id="next-title" className="text-3xl leading-tight sm:text-4xl">
            {t(`${step}.title`)}
          </h2>
          <p className="text-lg opacity-85">{t(`${step}.body`)}</p>
        </div>
        {children}
        {href && (
          <Button
            asChild
            size="lg"
            className="justify-self-start bg-band-foreground text-band hover:bg-band-foreground/90"
          >
            <Link href={href}>
              {t(`${step}.action`)}
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        )}
      </div>
      {href && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${PHOTO}-960.jpg`}
          srcSet={`${PHOTO}-500.jpg 500w, ${PHOTO}-960.jpg 960w`}
          sizes="(max-width: 767px) 0px, 20rem"
          alt=""
          className="hidden size-full object-cover md:block"
        />
      )}
    </section>
  );
}
