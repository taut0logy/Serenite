import { getTranslations } from 'next-intl/server';
import { SignInForm } from '@/features/auth/sign-in-form';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.signIn'))('title') };
}

export default function Page() {
  return <SignInForm />;
}
