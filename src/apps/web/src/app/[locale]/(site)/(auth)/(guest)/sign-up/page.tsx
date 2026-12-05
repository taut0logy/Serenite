import { getTranslations } from 'next-intl/server';
import { SignUpForm } from '@/features/auth/sign-up-form';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.signUp'))('title') };
}

export default function Page() {
  return <SignUpForm />;
}
