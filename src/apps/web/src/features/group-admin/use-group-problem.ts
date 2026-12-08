import { useTranslations } from 'next-intl';
import { useProblemMessage } from '@/features/auth/use-problem-message';
import type en from '../../i18n/messages/en.json';

type Key = keyof (typeof en)['groupAdmin']['problems'];
const KNOWN = [
  'group.not_found',
  'group.version_conflict',
  'group.capacity_below_members',
  'group.not_a_facilitator',
  'group.invalid_schedule',
  'group.facilitator_required',
  'group.facilitator_is_member',
  'occurrence.not_found',
  'occurrence.cancelled',
  'occurrence.past',
  'occurrence.overlap',
  'request.invalid',
  'auth.forbidden',
] as const;

export const problemCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
};

export function useGroupProblem() {
  const t = useTranslations('groupAdmin.problems');
  const fallback = useProblemMessage();
  return (error: unknown) => {
    const code = problemCode(error);
    return code && (KNOWN as readonly string[]).includes(code)
      ? t(code.replace('.', '_') as Key)
      : fallback(error);
  };
}
