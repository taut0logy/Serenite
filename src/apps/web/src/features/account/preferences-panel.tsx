import { DiaryLinkSection } from '@/features/companion/diary-link-section';
import { ConsentSection } from '@/features/assessment/consent-section';
import { ResearchConsentSection } from '@/features/assessment/research-consent-section';
import { PreferencesForm } from '@/features/notifications/preferences-form';
import { PushPanel } from '@/features/notifications/push-panel';
import { AssessmentSection } from './assessment-section';
import { CompanionLinkSection } from './companion-link-section';
import { GroupsSection } from './groups-section';
import { LanguageSection } from './language-section';

export function PreferencesPanel() {
  return (
    <>
      <LanguageSection />
      <PushPanel />
      <PreferencesForm />
      <CompanionLinkSection />
      <DiaryLinkSection />
      <AssessmentSection />
      <ConsentSection />
      <ResearchConsentSection />
      <GroupsSection />
    </>
  );
}
