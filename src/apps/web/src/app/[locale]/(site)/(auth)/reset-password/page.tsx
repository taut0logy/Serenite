import { getTranslations } from 'next-intl/server';
import { ResetPasswordForm, ResetPasswordLinkInvalid } from '@/features/auth/reset-password-form';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.resetPassword'))('title') };
}

export default async function Page({ searchParams }: PageProps<'/[locale]/reset-password'>) {
  const { token, error } = await searchParams;
  return typeof token === 'string' && token && !error ? (
    <ResetPasswordForm token={token} />
  ) : (
    <ResetPasswordLinkInvalid />
  );
}
