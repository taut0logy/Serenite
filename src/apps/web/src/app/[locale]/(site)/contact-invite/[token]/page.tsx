import { getTranslations } from 'next-intl/server';
import { ContactInvitePage } from '@/features/companion/contact-invite-page';

export async function generateMetadata() {
  return { title: (await getTranslations('contactInvite'))('title'), robots: { index: false } };
}

export default async function Page({ params }: PageProps<'/[locale]/contact-invite/[token]'>) {
  const { token } = await params;
  return <ContactInvitePage token={token} />;
}
