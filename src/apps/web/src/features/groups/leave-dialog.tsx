'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { redirectIfUnauthorized } from '@/features/auth/unauthorized';
import { ActionDialog } from './action-dialog';
import { leaveGroup } from './groups-api';

export function LeaveDialog({
  groupId,
  name,
  open,
  onOpenChange,
  onLeft,
}: {
  groupId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeft: () => void;
}) {
  const t = useTranslations('groups.leave');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    try {
      await leaveGroup(groupId);
      onOpenChange(false);
      onLeft();
    } catch (error) {
      redirectIfUnauthorized(error);
      setFailed(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) setFailed(false);
        onOpenChange(next);
      }}
      title={t('title', { name })}
      description={t('description')}
      confirmLabel={pending ? t('leaving') : t('confirm')}
      pending={pending}
      onConfirm={() => void confirm()}
    >
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {t('failed')}
        </p>
      )}
    </ActionDialog>
  );
}
