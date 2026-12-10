'use client';

import { useEffect, useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Checkbox } from '@/components/ui/checkbox';
import { ActionDialog } from './action-dialog';
import { acceptSuggestion } from './groups-api';
import { isSuggestionGone } from './problem-message';
import { ProblemNotice } from './problem-notice';
import { useJoin } from './use-join';

export function AcceptDialog({
  suggestionId,
  target,
  currentName,
  open,
  onOpenChange,
  onAccepted,
  onGone,
}: {
  suggestionId: string;
  target: { id: string; name: string };
  currentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccepted: () => void;
  onGone: () => void;
}) {
  const t = useTranslations('groups.accept');
  const id = useId();
  const [leave, setLeave] = useState(false);
  const [refusal, setRefusal] = useState<unknown>(null);
  const join = useJoin((key) => acceptSuggestion(suggestionId, target.id, leave, key), {
    onDone: onAccepted,
    onRefused: (error) => {
      setRefusal(error);
      if (isSuggestionGone(error)) onGone();
    },
  });
  const { reset } = join;
  useEffect(() => {
    if (open) {
      reset();
      setRefusal(null);
      setLeave(false);
    }
  }, [open, reset]);

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title', { name: target.name })}
      description={t('description')}
      confirmLabel={join.pending ? t('joining') : t('confirm')}
      pending={join.pending}
      onConfirm={() => void join.submit()}
    >
      <div className="flex min-h-touch items-center gap-3">
        <Checkbox id={id} checked={leave} onCheckedChange={(v) => setLeave(v === true)} />
        <label htmlFor={id} className="flex-1 py-2 text-sm">
          {t('alsoLeave', { name: currentName })}
        </label>
      </div>
      <p className="text-sm">{t('facilitatorSees')}</p>
      {join.lost && (
        <p role="alert" className="text-sm text-destructive">
          {t('lost')}
        </p>
      )}
      {refusal != null && <ProblemNotice error={refusal} />}
    </ActionDialog>
  );
}
