import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { AppSidebar } from '@/components/shell/app-sidebar';
import { MAIN_ID, SkipLink } from '@/components/shell/skip-link';
import { SiteHeader } from '@/components/shell/site-header';
import { LiveToast } from '@/features/notifications/live-toast';
import { NotificationsProvider } from '@/features/notifications/notifications-provider';
import { Toaster } from '@/components/ui/sonner';
import { ThemeScript } from '@/components/theme/theme-script';
import { routing } from '@/i18n/routing';
import { fontVariables } from '../../fonts';
import '../../globals.css';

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
    <html lang={await getLocale()} className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>
          <NotificationsProvider>
            <SkipLink />
            <SiteHeader />
            <div className="flex flex-1">
              <AppSidebar />
              <main
                id={MAIN_ID}
                tabIndex={-1}
                className="flex min-w-0 flex-1 flex-col outline-none"
              >
                {children}
              </main>
            </div>
            <Toaster containerAriaLabel={t('notifications')} />
            <LiveToast />
          </NotificationsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
