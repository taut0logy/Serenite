import { getTranslations } from 'next-intl/server';
import { ForgotPasswordForm } from '@/features/auth/forgot-password-form';

export async function generateMetadata() {
  return { title: (await getTranslations('auth.forgotPassword'))('title') };
}

export default function Page() {
  return <ForgotPasswordForm />;
}
