import { ClipboardCheckIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export function CheckinCard({ lastAt, due }: { lastAt: string | null; due: boolean }) {
  const t = useTranslations('dashboard.checkin');
  const locale = useLocale();
  const date =
    lastAt && new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(lastAt));
  return (
    <section
      aria-labelledby="checkin-card-title"
      className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-lg border-2 border-foreground bg-card p-5 sm:p-6"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-sm border-2 border-ink bg-sun text-ink">
        <ClipboardCheckIcon aria-hidden className="size-5" />
      </span>
      <div className="grid min-w-0 flex-1 basis-60 gap-1">
        <h2 id="checkin-card-title" className="section-title">
          {t('title')}
        </h2>
        <p className="text-muted-foreground">{due ? t('due') : date && t('last', { date })}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {due && (
          <Button asChild>
            <Link href="/assessment">{t('retake')}</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href="/assessment/results">{t('results')}</Link>
        </Button>
      </div>
    </section>
  );
}
