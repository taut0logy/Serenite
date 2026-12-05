import { getTranslations } from 'next-intl/server';
import { VerifyEmailResult } from '@/features/auth/verify-email-result';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.verifyEmail'))('title') };
}

export default async function Page({ searchParams }: PageProps<'/[locale]/verify-email'>) {
  const { error, verified } = await searchParams;
  const outcome = error ? 'invalid' : verified ? 'verified' : 'waiting';
  return <VerifyEmailResult outcome={outcome} />;
}
