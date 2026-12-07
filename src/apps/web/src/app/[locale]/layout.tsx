import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MAIN_ID, SkipLink } from '@/components/shell/skip-link';
import { SiteHeader } from '@/components/shell/site-header';
import { LiveToast } from '@/features/notifications/live-toast';
import { NotificationsProvider } from '@/features/notifications/notifications-provider';
import { Toaster } from '@/components/ui/sonner';
import { routing } from '@/i18n/routing';
import '../globals.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: { default: t('title'), template: `%s | ${t('title')}` },
    description: t('description'),
  };
}

export default async function LocaleLayout({ children }: LayoutProps<'/[locale]'>) {
  const t = await getTranslations('shell');
  return (
    <html lang={await getLocale()}>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <NotificationsProvider>
            <SkipLink />
            <SiteHeader />
            <main id={MAIN_ID} tabIndex={-1} className="flex flex-1 flex-col outline-none">
              {children}
            </main>
            <Toaster containerAriaLabel={t('notifications')} />
            <LiveToast />
          </NotificationsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
