import { useTranslations } from 'next-intl';
import { ReassessmentCard } from '@/features/assessment/reassessment-card';
import { AccountSection } from './account-section';

export function AssessmentSection() {
  const t = useTranslations('account.assessment');
  return (
    <AccountSection title={t('title')} description={t('description')}>
      <ReassessmentCard />
    </AccountSection>
  );
}
