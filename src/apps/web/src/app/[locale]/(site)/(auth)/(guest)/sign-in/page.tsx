import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { SignInForm } from '@/features/auth/sign-in-form';
import { parseProviders } from '@/features/auth/social-providers';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.signIn'))('title') };
}

export default async function Page() {
  await connection();
  return <SignInForm providers={parseProviders(process.env.SOCIAL_PROVIDERS)} />;
}
