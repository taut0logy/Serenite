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
