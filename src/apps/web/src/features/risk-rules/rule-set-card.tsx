'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StepUpRequired } from '../admin/step-up';
import { ConfirmDialog } from '@/features/group-admin/confirm-dialog';
import { useAssistantProblem } from '../companion/use-assistant-problem';
import { rulesApi, type RuleSet } from './rules-api';

export function RuleSetCard({
  set,
  onEdit,
  onSigned,
}: {
  set: RuleSet;
  onEdit: () => void;
  onSigned: () => void;
}) {
  const t = useTranslations('riskRules');
  const format = useFormatter();
  const problem = useAssistantProblem();
  const [asking, setAsking] = useState(false);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  const sign = async () => {
    try {
      await rulesApi.signOff(set.version);
      toast.success(t('confirm.done'));
      onSigned();
      return null;
    } catch (cause) {
      return cause instanceof StepUpRequired ? null : problem(cause);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle asChild>
          <h2 className="flex flex-wrap items-center gap-2 text-lg">
            {t('version', { version: set.version })}
            <span className="rounded-sm border-2 border-foreground px-2 py-0.5 text-sm font-normal">
              {t(`status.${set.status}`)}
            </span>
          </h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="grid gap-1 text-sm text-muted-foreground">
          <li className="break-words">
            {t('createdBy', { who: set.createdBy })} ·{' '}
            {t('createdAt', { when: when(set.createdAt) })}
          </li>
          <li className="break-words">
            {set.signedBy && set.signedAt
              ? `${t('signedBy', { who: set.signedBy })} · ${t('signedAt', { when: when(set.signedAt) })}`
              : t('notSigned')}
          </li>
          <li>{t('phrases', { count: set.entries.length })}</li>
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={onEdit}>
            {set.status === 'draft' ? t('edit') : t('copy')}
          </Button>
          {set.status === 'draft' && (
            <Button onClick={() => setAsking(true)}>{t('signOff')}</Button>
          )}
        </div>
      </CardContent>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('confirm.title', { version: set.version })}
        confirmLabel={t('confirm.action')}
        onConfirm={sign}
      >
        <p>{t('confirm.body')}</p>
      </ConfirmDialog>
    </Card>
  );
}
