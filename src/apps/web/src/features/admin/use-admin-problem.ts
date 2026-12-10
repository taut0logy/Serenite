import { useTranslations } from 'next-intl';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import { StepUpRequired } from './step-up';
import type en from '../../i18n/messages/en.json';

type Key = keyof (typeof en)['admin']['problems'];
const KNOWN = [
  'admin.self_action',
  'admin.last_admin',
  'admin.not_suspended',
  'admin.already_verified',
  'admin.confirm_mismatch',
  'admin.invalid_until',
  'auth.user_not_found',
  'auth.forbidden',
  'auth.invalid_cursor',
  'idempotency.key_required',
  'request.invalid',
  'group.not_found',
  'group.not_member',
  'group.full',
  'group.already_member',
  'group.limit_reached',
  'group.leads_group',
  'group.capacity_below_members',
  'group.version_conflict',
  'group.facilitator_required',
  'group.facilitator_is_member',
  'group.not_a_facilitator',
  'eligibility.risk_escalated',
  'eligibility.band_out_of_range',
  'eligibility.assessment_required',
  'eligibility.unavailable',
  'support.not_found',
  'support.not_a_responder',
  'support.closed',
  'notify.validation',
  'notify.not_found',
  'crisis.second_admin_required',
  'crisis.invalid_state',
] as const;

export function useAdminProblem() {
  const t = useTranslations('admin.problems');
  const fallback = useProblemMessage();
  return (error: unknown) => {
    if (error instanceof StepUpRequired) return t('stepUp');
    const code = (error as { code?: unknown } | null)?.code;
    const known = (KNOWN as readonly unknown[]).includes(code);
    return known ? t((code as string).replace(/\./g, '_') as Key) : fallback(error);
  };
}
