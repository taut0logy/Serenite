import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { ThemeScript } from '@/components/theme/theme-script';
import { routing } from '@/i18n/routing';
import { fontVariables } from '../../fonts';
import '../../globals.css';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('landing.meta');
  return {
    title: t('title'),
    description: t('description'),
    openGraph: { type: 'website', title: t('title'), description: t('description') },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function LandingLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <html lang={await getLocale()} className={fontVariables} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="bg-background text-foreground">{children}</body>
    </html>
  );
}
