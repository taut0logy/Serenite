'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { attempt, cancelOccurrence, type Occurrence } from './admin-api';
import { ConfirmDialog } from './confirm-dialog';
import { problemCode, useGroupProblem } from './use-group-problem';

export function CancelDialog({
  occurrence,
  onClose,
  onChanged,
}: {
  occurrence: Occurrence;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('groupAdmin.cancel');
  const problem = useGroupProblem();

  const confirm = async (): Promise<string | null> => {
    const result = await attempt(() => cancelOccurrence(occurrence.id));
    if ('data' in result) {
      onChanged();
      return null;
    }
    if (problemCode(result.error) === 'occurrence.past') {
      toast.error(problem(result.error));
      onChanged();
      return null;
    }
    return problem(result.error);
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('title')}
      confirmLabel={t('confirm')}
      destructive
      onConfirm={confirm}
    >
      <p>{t('body')}</p>
    </ConfirmDialog>
  );
}
