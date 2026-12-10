'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { ReasonDialog } from '../reason-dialog';
import { useAdminAction } from '../use-admin-action';
import { safetyApi, type Responders } from './safety-api';

export function AssignDialog({
  threadId,
  responders,
  onClose,
  onDone,
}: {
  threadId: string;
  responders: Responders['responders'];
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.safety.assign');
  const act = useAdminAction();
  const [choice, setChoice] = useState('');

  const confirm = async (reason: string) =>
    choice
      ? act('assign', (key) => safetyApi.assign(threadId, key, choice, reason), onDone)
      : t('choose');

  return (
    <ReasonDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('title')}
      confirmLabel={t('confirm')}
      onConfirm={confirm}
    >
      <p>{t('body')}</p>
      <div className="grid gap-1.5">
        <Label htmlFor="assign-responder">{t('label')}</Label>
        <NativeSelect
          id="assign-responder"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value="">{t('placeholder')}</option>
          {responders.map((r) => (
            <option key={r.userId} value={r.userId}>
              {r.name}
            </option>
          ))}
        </NativeSelect>
      </div>
    </ReasonDialog>
  );
}
