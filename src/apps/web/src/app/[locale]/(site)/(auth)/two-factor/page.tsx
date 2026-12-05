import { getTranslations } from 'next-intl/server';
import { TwoFactorForm } from '@/features/auth/two-factor-form';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.twoFactor'))('title') };
}

export default function Page() {
  return <TwoFactorForm />;
}
