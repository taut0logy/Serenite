import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { SignUpForm } from '@/features/auth/sign-up-form';
import { parseProviders } from '@/features/auth/social-providers';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.signUp'))('title') };
}

export default async function Page() {
  await connection();
  return <SignUpForm providers={parseProviders(process.env.SOCIAL_PROVIDERS)} />;
}
