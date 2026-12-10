import { ArrowRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type * as React from 'react';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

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
      className="relative grid gap-6 overflow-hidden rounded-3xl bg-band p-6 text-band-foreground sm:p-10"
    >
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
    </section>
  );
}
