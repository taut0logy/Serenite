import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/shell/page-header';
import { PHOTO_CREDITS } from '@/features/landing/credits';

export async function generateMetadata() {
  return { title: (await getTranslations('credits'))('title') };
}

export default async function Page() {
  const t = await getTranslations('credits');
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader title={t('title')} description={t('intro')} />
      <ul className="divide-y rounded-lg border-2 border-foreground bg-card">
        {PHOTO_CREDITS.map((c) => (
          <li key={c.page} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
            <a className="font-medium underline-offset-4 hover:underline" href={c.page}>
              {t('photo', { by: c.by })}
            </a>
            <a
              className="text-muted-foreground underline-offset-4 hover:underline"
              href={c.licenceUrl}
            >
              {c.licence}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
