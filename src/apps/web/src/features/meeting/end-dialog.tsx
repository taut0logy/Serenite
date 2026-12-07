'use client';

import { useTranslations } from 'next-intl';
import { ActionDialog } from '@/features/groups/action-dialog';

export function EndDialog({
  open,
  onOpenChange,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onConfirm: () => void;
}) {
  const t = useTranslations('meeting.end');
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('body')}
      confirmLabel={t('confirm')}
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}
