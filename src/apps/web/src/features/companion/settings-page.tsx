'use client';

import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shell/page-container';
import { Button } from '@/components/ui/button';
import { AccountSection } from '@/features/account/account-section';
import { Link } from '@/i18n/navigation';
import { CompanionSection } from './companion-section';
import { DiaryLinkSection } from './diary-link-section';
import { TranscriptsSection } from './transcripts-section';
import { WipeSection } from './wipe-section';

export function SettingsPage() {
  const t = useTranslations('companionSettings');
  return (
    <PageContainer className="grid max-w-2xl gap-6 py-8 sm:py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <CompanionSection />
      <DiaryLinkSection />
      <TranscriptsSection />
      <AccountSection title={t('contacts.title')} description={t('contacts.body')}>
        <Button asChild variant="outline" className="justify-self-start">
          <Link href="/companion/contacts">{t('contacts.open')}</Link>
        </Button>
      </AccountSection>
      <WipeSection />
      <Button asChild variant="outline" className="justify-self-start">
        <Link href="/companion">{t('back')}</Link>
      </Button>
    </PageContainer>
  );
}
