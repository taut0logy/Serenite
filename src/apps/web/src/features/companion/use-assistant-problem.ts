import { useTranslations } from 'next-intl';
import { StepUpRequired } from '@/features/admin/step-up';
import { useProblemMessage } from '@/features/auth/use-problem-message';

const KNOWN = [
  'contacts_full',
  'contact_exists',
  'contact_unavailable',
  'rate_limited',
  'invite_failed',
  'forbidden',
  'rule_set_not_draft',
] as const;
type Known = (typeof KNOWN)[number];

export const isExpired = (error: unknown) => (error as { status?: unknown } | null)?.status === 401;

export function useAssistantProblem() {
  const t = useTranslations('assistantProblems');
  const fallback = useProblemMessage();
  const admin = useTranslations('admin.problems');
  return (error: unknown) => {
    if (error instanceof StepUpRequired) return admin('stepUp');
    const code = (error as { code?: unknown } | null)?.code;
    const name = typeof code === 'string' ? code.replace(/^assistant\./, '') : '';
    return (KNOWN as readonly string[]).includes(name) ? t(name as Known) : fallback(error);
  };
}
