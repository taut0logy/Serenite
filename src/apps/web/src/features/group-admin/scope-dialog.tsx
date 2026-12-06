'use client';

import { useTranslations } from 'next-intl';
import { ConfirmDialog } from './confirm-dialog';

export function ScopeDialog({
  open,
  onOpenChange,
  scope,
  ending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scope: 'following' | 'all';
  ending: boolean;
  onConfirm: () => Promise<string | null>;
}) {
  const t = useTranslations('groupAdmin.scope');
  const mode = ending ? 'end' : 'save';
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(`${scope}.${mode}Title`)}
      confirmLabel={t(`${mode}Confirm`)}
      destructive={ending}
      onConfirm={onConfirm}
    >
      <p>{t(`${scope}.body`)}</p>
      <p>{t('replaced')}</p>
      <p>{t('started')}</p>
    </ConfirmDialog>
  );
}
