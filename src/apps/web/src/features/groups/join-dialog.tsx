'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ActionDialog } from './action-dialog';
import { GroupFacts } from './group-facts';
import { joinGroup, type GroupView } from './groups-api';
import { useJoin } from './use-join';

export function JoinDialog({
  group,
  open,
  onOpenChange,
  onJoined,
  onRefused,
}: {
  group: GroupView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJoined: () => void;
  onRefused: (error: unknown) => void;
}) {
  const t = useTranslations('groups.join');
  const join = useJoin((key) => joinGroup(group.id, key), {
    onDone: onJoined,
    onRefused,
  });
  const { reset } = join;
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title', { name: group.name })}
      description={t('description')}
      confirmLabel={join.pending ? t('joining') : t('confirm')}
      pending={join.pending}
      onConfirm={() => void join.submit()}
    >
      <GroupFacts group={group} />
      <p className="text-sm">{t('facilitatorSees')}</p>
      <p className="text-sm">{t('leaveAnyTime')}</p>
      {join.lost && (
        <p role="alert" className="text-sm text-destructive">
          {t('lost')}
        </p>
      )}
    </ActionDialog>
  );
}
