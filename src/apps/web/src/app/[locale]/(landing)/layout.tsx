import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { ThemeScript } from '@/components/theme/theme-script';
import { KitLoader } from '@/features/landing/kit-loader';
import { routing } from '@/i18n/routing';
import { fontVariables } from '../../fonts';

const KIT = [
  'system.css',
  'ui/cards.css',
  'motion/motion.css',
  'layout/layout.css',
  'serenite.css',
];
const ENTER = `document.documentElement.classList.add('m-enter','mo-js');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},700);setTimeout(function(){document.documentElement.classList.add('mo-safe')},2500)`;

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
    other: { 'site-kind': 'software', 'page-type': 'software' },
  };
}

export default async function LandingLayout({ children }: LayoutProps<'/[locale]'>) {
  return (
    <html
      lang={await getLocale()}
      className={fontVariables}
      data-type="software"
      data-radius="soft"
      data-buttons="solid"
      data-motion=""
      data-ground="sage"
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
        {KIT.map((href) => (
          <link key={href} rel="stylesheet" href={`/assets/${href}`} />
        ))}
        <script dangerouslySetInnerHTML={{ __html: ENTER }} />
      </head>
      <body>
        {children}
        <KitLoader />
      </body>
    </html>
  );
}
