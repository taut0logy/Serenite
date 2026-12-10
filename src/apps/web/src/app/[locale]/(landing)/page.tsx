import { getLocale } from 'next-intl/server';
import { hasSession } from '@/features/account/require-session';
import { LandingPage } from '@/features/landing/landing-page';
import { redirect } from '@/i18n/navigation';

export default async function Page() {
  if (await hasSession()) redirect({ href: '/home', locale: await getLocale() });
  return <LandingPage />;
}
