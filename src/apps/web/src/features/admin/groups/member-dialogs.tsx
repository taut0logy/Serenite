'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { loadAllGroups } from '@/features/group-admin/admin-api';
import { ReasonDialog } from '../reason-dialog';
import { useAdminAction } from '../use-admin-action';
import { membersApi, type Member } from './members-api';

interface Props {
  groupId: string;
  member: Member;
  onClose: () => void;
  onDone: () => void;
}

export function RemoveDialog({ groupId, member, onClose, onDone }: Props) {
  const t = useTranslations('admin.members.remove');
  const act = useAdminAction();
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('title', { name: member.name })}
      confirmLabel={t('confirm')}
      destructive
      onConfirm={(reason) =>
        act('remove', (key) => membersApi.remove(groupId, member.userId, key, reason), onDone)
      }
    >
      <p>{t('body')}</p>
    </ReasonDialog>
  );
}

export function MoveDialog({ groupId, member, onClose, onDone }: Props) {
  const t = useTranslations('admin.members.move');
  const act = useAdminAction();
  const [targets, setTargets] = useState<{ id: string; name: string }[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [choice, setChoice] = useState('');

  useEffect(() => {
    loadAllGroups().then(
      (all) => setTargets(all.filter((g) => g.id !== groupId)),
      () => setLoadFailed(true),
    );
  }, [groupId]);

  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('title', { name: member.name })}
      confirmLabel={t('confirm')}
      onConfirm={(reason) =>
        choice
          ? act(
              'move',
              (key) => membersApi.move(groupId, member.userId, key, choice, reason),
              onDone,
            )
          : Promise.resolve(t('choose'))
      }
    >
      <p>{t('body')}</p>
      <div className="grid gap-1.5">
        <Label htmlFor="move-target">{t('field')}</Label>
        <NativeSelect
          id="move-target"
          value={choice}
          disabled={!targets}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value="">{t('placeholder')}</option>
          {targets?.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </NativeSelect>
        {loadFailed && (
          <p role="alert" className="error-text">
            {t('loadFailed')}
          </p>
        )}
      </div>
    </ReasonDialog>
  );
}
